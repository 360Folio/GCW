/* Pure helpers for source numbers in story text (no database or network), so they are unit-tested. */

/**
 * Turns the AI's [S1][S3] markers into numbered citations placed before the
 * full stop, as in a paper: "…killed two staff. [S1][S3]" → "…killed two staff [1, 3]."
 * The numbers follow the story's source list. Markers for sources that don't
 * exist are dropped.
 */
export function citeSources(body: string, sourceCount: number): string {
  return body
    .replace(/([.!?…]?)((?:\s*\[S\d+\])+)/g, (_m, punct: string, markers: string) => {
      const ns = [...new Set([...markers.matchAll(/S(\d+)/g)].map((x) => Number(x[1])))]
        .filter((n) => n >= 1 && n <= sourceCount)
        .sort((a, b) => a - b);
      return (ns.length ? ` [${ns.join(", ")}]` : "") + punct;
    })
    .trim();
}

/** "[1]" or "[1, 3]" in story text, not followed by "(" (that would be a Markdown link). */
export const CITATION = /\[(\d{1,2}(?:\s*,\s*\d{1,2})*)\](?![(:[])/g;

/**
 * Prepares story Markdown for display: each citation becomes a link the page
 * renders as a raised [1, 3] pointing at the numbered sources. Numbers above
 * `sourceCount` are left as plain text.
 */
export function linkCitations(markdown: string, sourceCount: number): string {
  return markdown.replace(CITATION, (whole, list: string) => {
    const ns = list.split(",").map((n) => Number(n.trim()));
    if (!ns.every((n) => n >= 1 && n <= sourceCount)) return whole;
    return `[${ns.join(", ")}](#cite-${ns.join("-")})`;
  });
}
