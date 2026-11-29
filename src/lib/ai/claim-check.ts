/*
 * A second, non-AI check on each claim the AI pulls out of its draft: the
 * quote it gives must really appear in the source it names, and every
 * number in the claim must appear in that source. Anything that fails is
 * flagged for the editor. No database or network, so it is unit-tested.
 */

const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[‘’`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

/** Numbers as written ("1,200", "3.5", "12") with separators removed. */
export function numbersIn(text: string): string[] {
  return [...new Set((text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, "")))].filter(
    (n) => n.length > 0,
  );
}

export type ClaimCheck = { status: "supported" | "flagged"; note: string | null };

export function checkClaim(claim: { text: string; quote: string | null }, sourceText: string | null): ClaimCheck {
  if (sourceText === null) return { status: "flagged", note: "The AI didn't name a source for this." };
  const source = normalise(sourceText);
  const quote = claim.quote ? normalise(claim.quote) : "";
  if (quote.length < 12) return { status: "flagged", note: "The AI didn't quote the source for this. Check it against the source." };
  if (!source.includes(quote)) {
    return { status: "flagged", note: "The AI's quote wasn't found in the source text. Check it against the source." };
  }
  const sourceNumbers = new Set(numbersIn(source));
  const missing = numbersIn(claim.text).filter((n) => !sourceNumbers.has(n));
  if (missing.length) {
    return { status: "flagged", note: `The number${missing.length > 1 ? "s" : ""} ${missing.join(", ")} ${missing.length > 1 ? "aren't" : "isn't"} in the source. Check it.` };
  }
  return { status: "supported", note: null };
}
