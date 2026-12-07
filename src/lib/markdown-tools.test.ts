import assert from "node:assert/strict";
import { test } from "node:test";
import { formatLines, wrapSelection } from "./markdown-tools";

test("selected lines become a numbered list, set apart from the paragraph above", () => {
  const text = "Questions remain:\nIs the army ready?\nWill investors stay?\nWhat next?";
  const s = text.indexOf("Is");
  const r = formatLines(text, s, text.length, "number");
  assert.equal(r.value, "Questions remain:\n\n1. Is the army ready?\n2. Will investors stay?\n3. What next?");
  // Pressing the button again removes the numbers.
  const back = formatLines(r.value, r.start, r.end, "number");
  assert.equal(back.value, "Questions remain:\n\n" + "Is the army ready?\nWill investors stay?\nWhat next?");
});

test("a bullet replaces a number, and a lone line becomes a subheading", () => {
  assert.equal(formatLines("1. One\n2. Two", 0, 13, "bullet").value, "- One\n- Two");
  assert.equal(formatLines("Background", 3, 3, "heading").value, "## Background");
});

test("bold wraps the selection, or a placeholder when nothing is selected", () => {
  assert.deepEqual(wrapSelection("a word here", 2, 6, "**", "**", "bold"), { value: "a **word** here", start: 4, end: 8 });
  assert.equal(wrapSelection("ab", 1, 1, "_", "_", "italic").value, "a_italic_b");
});
