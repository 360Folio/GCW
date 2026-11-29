import assert from "node:assert/strict";
import { test } from "node:test";
import { sseToCompletion, unfence } from "./router-fetch";

test("a streamed router answer is joined into one reply", () => {
  const sse = [
    'data: {"id":"c1","model":"free","created":1,"choices":[{"index":0,"delta":{"role":"assistant","content":"rea"}}]}',
    'data: {"id":"c1","choices":[{"index":0,"delta":{"content":"dy"},"finish_reason":"stop"}]}',
    'data: {"id":"c1","choices":[],"usage":{"prompt_tokens":5,"completion_tokens":1,"total_tokens":6}}',
    "data: [DONE]",
  ].join("\n\n");
  const r = sseToCompletion(sse) as { choices: { message: { content: string }; finish_reason: string }[]; usage: { total_tokens: number }; model: string };
  assert.equal(r.choices[0].message.content, "ready");
  assert.equal(r.choices[0].finish_reason, "stop");
  assert.equal(r.usage.total_tokens, 6);
  assert.equal(r.model, "free");
  assert.equal(sseToCompletion("<html>tunnel page</html>"), null);
});

test("code fences around a JSON answer are removed", () => {
  assert.equal(unfence('```json\n{"a":1}\n```'), '{"a":1}');
  assert.equal(unfence('{"a":1}'), '{"a":1}');
});
