/* Pure text edits behind the story editor's formatting buttons (unit-tested). */

export type Edit = { value: string; start: number; end: number };
export type LineKind = "bullet" | "number" | "quote" | "heading";

/** Puts `before`/`after` around the selection (or a placeholder) and selects the inner text. */
export function wrapSelection(value: string, s: number, e: number, before: string, after: string, placeholder: string): Edit {
  const inner = value.slice(s, e) || placeholder;
  return { value: value.slice(0, s) + before + inner + after + value.slice(e), start: s + before.length, end: s + before.length + inner.length };
}

const BULLET = /^\s*[-*+]\s+/;
const NUMBER = /^\s*\d+[.)]\s+/;
const QUOTE = /^\s*>\s?/;
const HEADING = /^#{2,3}\s+/;
const HAS: Record<LineKind, RegExp> = { bullet: BULLET, number: NUMBER, quote: QUOTE, heading: HEADING };
const strip = (l: string) => l.replace(BULLET, "").replace(NUMBER, "").replace(QUOTE, "").replace(HEADING, "");

/**
 * Adds a mark to the start of every selected line (numbering a numbered list),
 * or removes it if all of them have it already. A new list, quote or heading
 * gets a blank line above it so it never merges into the paragraph before.
 */
export function formatLines(value: string, s: number, e: number, kind: LineKind): Edit {
  const from = value.lastIndexOf("\n", s - 1) + 1;
  const endAt = e > s && value[e - 1] === "\n" ? e - 1 : e;
  const nl = value.indexOf("\n", endAt);
  const to = nl === -1 ? value.length : nl;
  const block = value.slice(from, to).split("\n");
  const filled = block.filter((l) => l.trim());
  const removing = filled.length > 0 && filled.every((l) => HAS[kind].test(l));
  let n = 0;
  const out = block.map((l) => {
    if (!l.trim()) return l;
    const text = strip(l);
    if (removing) return text;
    return { bullet: `- ${text}`, number: `${++n}. ${text}`, quote: `> ${text}`, heading: `## ${text}` }[kind];
  });
  let before = value.slice(0, from);
  if (!removing && before && !before.endsWith("\n\n")) before = before.replace(/\n*$/, "\n\n");
  const joined = out.join("\n");
  return { value: before + joined + value.slice(to), start: before.length, end: before.length + joined.length };
}
