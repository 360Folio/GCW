/* Pure helper for AI drafts (no database or network), so it is unit-tested. */

/**
 * Turns the AI's [S1][S2] markers into links to the outlets, placed before
 * the full stop: "…killed two staff. [S1][S3]" → "…killed two staff ([BBC](…), [Dawn](…))."
 */
export function citeSources(body: string, list: { publisher: string; url: string }[]): string {
  return body
    .replace(/([.!?…]?)((?:\s*\[S\d+\])+)/g, (_m, punct: string, markers: string) => {
      const ns = [...new Set([...markers.matchAll(/S(\d+)/g)].map((x) => Number(x[1])))];
      const links = ns.map((n) => list[n - 1]).filter(Boolean).map((s) => `[${s.publisher.replace(/[[\]]/g, "")}](${s.url.replace(/[()\s]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`)})`);
      return (links.length ? ` (${links.join(", ")})` : "") + punct;
    })
    .trim();
}
