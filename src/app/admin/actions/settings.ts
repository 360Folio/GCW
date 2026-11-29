"use server";

import { generateText } from "ai";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { appSettings } from "@/db/schema";
import { done, fail, guard, text, type ActionResult } from "@/lib/admin-guard";
import {
  AI_PROVIDERS,
  AI_SETTINGS_KEY,
  explainAiError,
  getAiSettings,
  getModel,
  isAiProvider,
  settingsSecret,
  type StoredAiSettings,
} from "@/lib/ai/config";
import { isHttpUrl } from "@/lib/editorial";
import { seal } from "@/lib/secret-box";

/** Saves the AI connection. A blank key field keeps the saved key. */
export async function saveAiSettings(fd: FormData): Promise<ActionResult> {
  const { session, log } = await guard();
  const provider = text(fd, "provider");
  if (!isAiProvider(provider)) return fail("Choose a provider.");
  const model = text(fd, "model") || AI_PROVIDERS[provider].defaultModel;
  if (!model) return fail("Type the model name, as your provider shows it (for example in its dashboard or docs).");
  if (model.length > 200 || /\s/.test(model)) return fail("The model name can't contain spaces.");

  let baseUrl: string | null = null;
  if (AI_PROVIDERS[provider].needsBaseUrl) {
    baseUrl = text(fd, "baseUrl").replace(/\/+$/, "");
    if (!isHttpUrl(baseUrl)) return fail("Add the router's API address, for example https://openrouter.ai/api/v1");
  }

  const previous = await getAiSettings();
  const newKey = text(fd, "apiKey");
  let keySealed = previous?.keySealed ?? null;
  let keyHint = previous?.keyHint ?? null;
  if (newKey) {
    if (newKey.length > 500 || /\s/.test(newKey)) return fail("That doesn't look like an API key (it has spaces or is very long).");
    keySealed = seal(newKey, settingsSecret());
    keyHint = newKey.slice(-4);
  }
  if (text(fd, "intent") === "remove-key") {
    keySealed = null;
    keyHint = null;
  }
  if (!keySealed && provider !== "openai_compatible") return fail("Paste your API key.");

  const value: StoredAiSettings = { provider, model, baseUrl, keySealed, keyHint };
  await getDb()
    .insert(appSettings)
    .values({ key: AI_SETTINGS_KEY, value, updatedBy: session.user.id })
    .onDuplicateKeyUpdate({ set: { value, updatedBy: session.user.id } });
  await log({
    action: "settings.ai",
    entityType: "settings",
    entityId: AI_SETTINGS_KEY,
    details: { provider, model, baseUrl, keyChanged: Boolean(newKey) || text(fd, "intent") === "remove-key" },
  });
  refresh();
  return done("Saved. Use “Test connection” to check it works.");
}

/** Sends a tiny request with the saved settings. */
export async function testAiConnection(): Promise<ActionResult> {
  await guard();
  try {
    const { model, settings } = await getModel();
    const started = Date.now();
    const { text: reply } = await generateText({
      model,
      prompt: "Reply with exactly the word: ready",
      maxOutputTokens: 2000,
      abortSignal: AbortSignal.timeout(60_000),
    });
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    return done(`Connected to ${settings.model} (${secs} s). It replied: “${reply.trim().slice(0, 60)}”.`);
  } catch (error) {
    return fail(explainAiError(error));
  }
}
