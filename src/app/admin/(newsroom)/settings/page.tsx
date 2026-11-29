import type { Metadata } from "next";
import { saveAiSettings, testAiConnection } from "@/app/admin/actions/settings";
import { requireAdmin } from "@/lib/admin-session";
import { AI_PROVIDERS, getAiSettings } from "@/lib/ai/config";
import { ActionForm } from "../../_ui/action-form";
import { btn, btnPrimary, Card, Field, input, PageTitle } from "../../_ui/ui";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireAdmin();
  const ai = await getAiSettings();
  const provider = ai?.provider ?? "anthropic";
  const suggestions = Object.values(AI_PROVIDERS).flatMap((p) => p.models);

  return (
    <div className="max-w-3xl space-y-6">
      <PageTitle kicker="Used only when you press “Draft with AI” or “Translate to Urdu with AI”.">Settings</PageTitle>

      <Card title="AI connection">
        <ActionForm action={saveAiSettings} className="space-y-4">
          <Field label="Provider">
            <select name="provider" defaultValue={provider} className={input}>
              {Object.entries(AI_PROVIDERS).map(([key, p]) => (
                <option key={key} value={key}>
                  {p.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Model"
            hint={
              <>
                For Claude, <code>claude-opus-5-5</code> writes best; <code>claude-sonnet-5-5</code> and <code>claude-haiku-5-5</code> cost less. For OpenAI or a
                router, type the model name exactly as your provider lists it.
              </>
            }
          >
            <input name="model" defaultValue={ai?.model ?? AI_PROVIDERS.anthropic.defaultModel} list="ai-models" autoComplete="off" spellCheck={false} className={input} />
            <datalist id="ai-models">
              {suggestions.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </Field>
          <Field
            label="Router address (only for an OpenAI-compatible router)"
            hint="The router's API address, e.g. https://openrouter.ai/api/v1. It must be reachable from the server: a router running only on your own computer (localhost) can't be reached from Hostinger."
          >
            <input name="baseUrl" type="url" defaultValue={ai?.baseUrl ?? ""} placeholder="https://…/v1" spellCheck={false} className={input} />
          </Field>
          <Field
            label="API key"
            hint={
              ai?.keyHint
                ? `A key ending in …${ai.keyHint} is saved. Leave this blank to keep it, or paste a new one to replace it.`
                : "Stored encrypted. It's never shown again after you save it."
            }
          >
            <input name="apiKey" type="password" autoComplete="off" spellCheck={false} placeholder={ai?.keyHint ? `•••• ${ai.keyHint}` : "Paste your key"} className={input} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <button name="intent" value="save" className={btnPrimary}>
              Save
            </button>
            {ai?.keyHint && ai.provider === "openai_compatible" ? (
              <button name="intent" value="remove-key" className={btn}>
                Save without a key
              </button>
            ) : null}
          </div>
        </ActionForm>
      </Card>

      <Card title="Test the connection">
        <p className="mb-3 text-sm text-neutral-600">
          Sends one tiny request with the saved settings{ai ? ` (${AI_PROVIDERS[ai.provider].label}, ${ai.model})` : ""}. It costs a fraction of a cent.
        </p>
        <ActionForm action={testAiConnection} pendingText="Asking the AI…">
          <button className={btn} disabled={!ai}>
            Test connection
          </button>
        </ActionForm>
      </Card>
    </div>
  );
}
