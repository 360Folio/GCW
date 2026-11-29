/*
 * Some OpenAI-compatible routers (9router among them) answer in streaming
 * form ("data: {...}" lines) even when asked for one whole reply. The AI SDK
 * then fails with "Invalid JSON response". This fetch wrapper puts such a
 * stream back together into one ordinary chat completion, and leaves every
 * other answer untouched. The assembling part is pure, so it is unit-tested.
 */

type Delta = {
  content?: string | null;
  reasoning_content?: string | null;
  tool_calls?: { index?: number; id?: string; type?: string; function?: { name?: string; arguments?: string } }[];
};
type Chunk = {
  id?: string;
  model?: string;
  created?: number;
  choices?: { index?: number; delta?: Delta; finish_reason?: string | null }[];
  usage?: unknown;
};

/** Joins the chunks of a streamed chat completion into one. Null if the text isn't such a stream. */
export function sseToCompletion(text: string): Record<string, unknown> | null {
  const chunks: Chunk[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^data:\s*(.*)$/.exec(line.trim());
    if (!m || !m[1] || m[1] === "[DONE]") continue;
    try {
      chunks.push(JSON.parse(m[1]) as Chunk);
    } catch {
      /* skip a broken line */
    }
  }
  if (!chunks.length || !chunks.some((c) => Array.isArray(c.choices))) return null;

  let content = "";
  let reasoning = "";
  let finish: string | null = null;
  let usage: unknown;
  const tools = new Map<number, { id?: string; type: string; function: { name: string; arguments: string } }>();
  for (const c of chunks) {
    if (c.usage) usage = c.usage;
    for (const ch of c.choices ?? []) {
      if ((ch.index ?? 0) !== 0) continue;
      const d = ch.delta ?? {};
      if (d.content) content += d.content;
      if (d.reasoning_content) reasoning += d.reasoning_content;
      for (const tc of d.tool_calls ?? []) {
        const i = tc.index ?? 0;
        const t = tools.get(i) ?? { type: "function", function: { name: "", arguments: "" } };
        if (tc.id) t.id = tc.id;
        if (tc.function?.name) t.function.name += tc.function.name;
        if (tc.function?.arguments) t.function.arguments += tc.function.arguments;
        tools.set(i, t);
      }
      if (ch.finish_reason) finish = ch.finish_reason;
    }
  }

  const first = chunks[0];
  return {
    id: first.id ?? "router-stream",
    object: "chat.completion",
    created: first.created ?? Math.floor(Date.now() / 1000),
    model: chunks.find((c) => c.model)?.model ?? "",
    choices: [
      {
        index: 0,
        message: {
          role: "assistant",
          content,
          ...(reasoning ? { reasoning_content: reasoning } : {}),
          ...(tools.size ? { tool_calls: [...tools.entries()].sort((a, b) => a[0] - b[0]).map(([, t]) => t) } : {}),
        },
        finish_reason: finish ?? (tools.size ? "tool_calls" : "stop"),
      },
    ],
    ...(usage ? { usage } : {}),
  };
}

/** Removes ```json … ``` around an answer: some models fence JSON even when asked not to. */
export function unfence(text: string): string {
  const m = /^\s*```(?:json)?\s*\n([\s\S]*?)\n?```\s*$/i.exec(text);
  return m ? m[1] : text;
}

function unfenceReply(reply: Record<string, unknown>): Record<string, unknown> {
  const msg = (reply.choices as { message?: { content?: unknown } }[] | undefined)?.[0]?.message;
  if (msg && typeof msg.content === "string") msg.content = unfence(msg.content);
  return reply;
}

/** fetch for the router: turns a streamed answer to a non-streaming request into one JSON reply. */
export const routerFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  let request: { stream?: boolean; response_format?: unknown } = {};
  try {
    if (typeof init?.body === "string") request = JSON.parse(init.body);
  } catch {
    /* not JSON */
  }
  if (request.stream === true || !res.ok) return res;

  const text = await res.text();
  const headers = new Headers(res.headers);
  headers.delete("content-length");
  headers.delete("content-encoding");
  let reply: Record<string, unknown> | null = text.trimStart().startsWith("data:") ? sseToCompletion(text) : null;
  if (!reply) {
    try {
      reply = JSON.parse(text);
    } catch {
      return new Response(text, { status: res.status, statusText: res.statusText, headers });
    }
  }
  if (request.response_format && reply) reply = unfenceReply(reply);
  headers.set("content-type", "application/json");
  return new Response(JSON.stringify(reply), { status: res.status, headers });
};
