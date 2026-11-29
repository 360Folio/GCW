/*
 * Groups feed items that are about the same event, by comparing the
 * important words in their headlines. Cheap and needs no AI; the editor
 * sees each group once in Incoming instead of five copies of one story.
 */

const STOP = new Set(
  (
    "a an the and or but nor of in on at to for from by with without into onto over under about after before " +
    "as is are was were be been being has have had do does did will would can could should may might must " +
    "it its this that these those he she they them his her their we our you your i me my " +
    "not no yes all any some more most less many much than then there here who whom whose what which when where why how " +
    "says said say tells told report reports reported according amid also just new news latest live update updates " +
    "video watch photos pictures explained analysis opinion breaking day days week weeks year years first last up out off"
  ).split(" "),
);

/** Important words of a headline, lower-cased, with simple plurals removed. */
export function keywordsOf(title: string): string[] {
  const words = title
    .toLowerCase()
    .normalize("NFKC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !STOP.has(w) && (w.length >= 3 || /^\d+$/.test(w)))
    .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
  return [...new Set(words)];
}

/** Share of the shorter headline's words that the other one also has (0 to 1). */
export function similarity(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const setB = new Set(b);
  const shared = a.filter((w) => setB.has(w)).length;
  if (shared < 2) return 0; // one shared word ("Gaza", "Ukraine") isn't enough
  return shared / Math.min(a.length, b.length);
}

export const SAME_EVENT = 0.5;

/** The group an item belongs in, or null to start a new one. */
export function bestGroup<G extends { id: string; keywords: string[] }>(keywords: string[], groups: G[]): G | null {
  let best: G | null = null;
  let bestScore = SAME_EVENT;
  for (const g of groups) {
    const s = similarity(keywords, g.keywords);
    if (s >= bestScore) {
      best = g;
      bestScore = s;
    }
  }
  return best;
}
