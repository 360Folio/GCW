import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { appSettings } from "@/db/schema";
import { unseal } from "@/lib/secret-box";
import { routerFetch } from "./router-fetch";

/*
 * The AI connection the editor sets on the Settings page: Claude, OpenAI, or
 * any OpenAI-compatible router (9router, OpenRouter, LiteLLM…). The API key
 * is stored encrypted (src/lib/secret-box.ts) and never sent back to the
 * browser.
 */

export const AI_PROVIDERS = {
  anthropic: {
    label: "Claude (Anthropic)",
    defaultModel: "claude-opus-5-5",
    models: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"],
    needsBaseUrl: false,
  },
  openai: { label: "OpenAI", defaultModel: "", models: [] as string[], needsBaseUrl: false },
  openai_compatible: {
    label: "OpenAI-compatible router (9router, OpenRouter…)",
    defaultModel: "",
    models: [] as string[],
    needsBaseUrl: true,
  },
} as const;

export type AiProvider = keyof typeof AI_PROVIDERS;
export const isAiProvider = (v: string): v is AiProvider => v in AI_PROVIDERS;

export type StoredAiSettings = {
  provider: AiProvider;
  model: string;
  baseUrl: string | null;
  keySealed: string | null;
  keyHint: string | null; // last 4 characters, to recognise the saved key
};

export const AI_SETTINGS_KEY = "ai";

export async function getAiSettings(): Promise<StoredAiSettings | null> {
  const [row] = await getDb().select().from(appSettings).where(eq(appSettings.key, AI_SETTINGS_KEY)).limit(1);
  const v = row?.value as Partial<StoredAiSettings> | undefined;
  if (!v?.provider || !isAiProvider(v.provider) || !v.model) return null;
  return {
    provider: v.provider,
    model: v.model,
    baseUrl: v.baseUrl ?? null,
    keySealed: v.keySealed ?? null,
    keyHint: v.keyHint ?? null,
  };
}

export class AiNotReady extends Error {}

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new AiNotReady("AUTH_SECRET is not set on the server.");
  return s;
};

/** The secret used to encrypt the API key (throws if AUTH_SECRET is missing). */
export const settingsSecret = () => secret();

/** The model to call, built from the saved settings. */
export async function getModel(): Promise<{ model: LanguageModel; settings: StoredAiSettings }> {
  const settings = await getAiSettings();
  if (!settings) throw new AiNotReady("Connect an AI provider first, on the Settings page.");
  const apiKey = settings.keySealed ? unseal(settings.keySealed, secret()) : null;
  if (settings.keySealed && apiKey === null) {
    throw new AiNotReady("The saved API key can't be read (the server's AUTH_SECRET changed). Enter the key again on the Settings page.");
  }
  if (!apiKey && settings.provider !== "openai_compatible") {
    throw new AiNotReady("Add your API key on the Settings page.");
  }

  switch (settings.provider) {
    case "anthropic":
      return { model: createAnthropic({ apiKey: apiKey! })(settings.model), settings };
    case "openai":
      return { model: createOpenAI({ apiKey: apiKey! })(settings.model), settings };
    case "openai_compatible":
      if (!settings.baseUrl) throw new AiNotReady("Add the router's address on the Settings page.");
      return {
        model: createOpenAICompatible({
          name: "router",
          baseURL: settings.baseUrl,
          apiKey: apiKey ?? undefined,
          fetch: routerFetch,
        })(settings.model),
        settings,
      };
  }
}

/**
 * Routers only get "answer in JSON" from the AI library, not the layout of the
 * answer, so for a router the layout is written into the prompt as well.
 */
export function replyLayout(settings: StoredAiSettings, schema: z.ZodType): string {
  if (settings.provider !== "openai_compatible") return "";
  return `\n\nAnswer with only one JSON object (no code fences, no other text) that follows this JSON Schema:\n${JSON.stringify(z.toJSONSchema(schema))}`;
}

/** A message the editor can act on, from whatever the AI call threw. */
export function explainAiError(error: unknown): string {
  if (error instanceof AiNotReady) return error.message;
  const e = error as { statusCode?: number; message?: string; name?: string; cause?: { code?: string }; responseBody?: string };
  switch (e?.statusCode) {
    case 400:
      return `The AI service refused the request: ${short(e.message)}`;
    case 401:
    case 403:
      return "The AI service refused the API key. Check the key on the Settings page.";
    case 404:
      return "The AI service doesn't know that model name. Check the model on the Settings page.";
    case 402:
    case 429:
      return "The AI service is rate-limiting you or the account is out of credit. Try again later or check your billing.";
  }
  if (typeof e?.statusCode === "number" && e.statusCode >= 500) return "The AI service had a problem. Try again in a minute.";
  if (e?.name === "AbortError" || e?.name === "TimeoutError") return "The AI took too long to answer. Try again.";
  if (e?.name?.includes("NoObjectGenerated") || e?.name?.includes("JSONParse") || e?.name?.includes("TypeValidation")) {
    return "The AI's answer wasn't in the expected format. Try again, or pick a stronger model on the Settings page.";
  }
  if (/Invalid JSON response/i.test(e?.message ?? "")) {
    // Show the start of what came back, so a wrong address or a tunnel page is easy to spot.
    const got = short((e.responseBody ?? "").replace(/<[^>]+>/g, " ")).slice(0, 160);
    return `The AI service answered with something that isn’t an AI reply. Check the router address and model name. It sent: “${got || "nothing"}”`;
  }
  if (e?.cause?.code || /fetch failed|ECONN|ENOTFOUND/i.test(e?.message ?? "")) {
    return "Couldn't reach the AI service. Check the router address and that the server can reach it.";
  }
  console.error("AI call failed", error);
  return `The AI call failed: ${short(e?.message)}`;
}

const short = (m?: string) => (m ?? "unknown error").replace(/\s+/g, " ").slice(0, 200);
