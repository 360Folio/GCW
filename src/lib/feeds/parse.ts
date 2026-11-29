import { XMLParser } from "fast-xml-parser";

/*
 * Reads RSS 2.0, RSS 1.0 (RDF) and Atom feeds into one simple shape.
 * No database or network here, so it can be unit-tested.
 */

export type ParsedItem = {
  guid: string;
  url: string;
  title: string;
  summary: string | null;
  publishedAt: Date | null;
};

export type ParsedFeed = { title: string | null; siteUrl: string | null; items: ParsedItem[] };

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true, // dc:date -> date, content:encoded -> encoded, rdf:RDF -> RDF
  // Entities are decoded by decodeEntities() below. Leaving the parser's own
  // entity handling off means a hostile feed can't expand DOCTYPE entities.
  processEntities: false,
  htmlEntities: false,
  parseTagValue: false,
  trimValues: true,
});

const asArray = <T>(v: T | T[] | undefined | null): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

/** Text of a node that may be a string, a number, or an object with "#text". */
function textOf(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (Array.isArray(v)) return textOf(v[0]);
  if (typeof v === "object" && "#text" in (v as Record<string, unknown>)) return textOf((v as Record<string, unknown>)["#text"]);
  return "";
}

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
};

export function decodeEntities(s: string): string {
  // Twice, for feeds that escape their HTML twice ("&amp;amp;").
  for (let i = 0; i < 2; i++) {
    s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
      if (code[0] === "#") {
        const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
      }
      return NAMED[code.toLowerCase()] ?? m;
    });
  }
  return s;
}

/** Plain text from a bit of HTML: tags removed, entities decoded, spaces tidied. */
export function htmlToText(html: string, maxLength = 2000): string {
  const text = decodeEntities(
    html
      .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/p>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/<[^>]+>/g, " ") // tags that were escaped in the feed
    .replace(/\s+/g, " ")
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}

function parseDate(v: string): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function atomLink(link: unknown): string {
  for (const l of asArray(link as Record<string, unknown> | Record<string, unknown>[])) {
    if (typeof l === "string") return l;
    const rel = l?.["@_rel"];
    if (!rel || rel === "alternate") return textOf(l?.["@_href"]);
  }
  return "";
}

function toItem(raw: Record<string, unknown>, atom: boolean): ParsedItem | null {
  const title = htmlToText(textOf(raw.title), 500);
  let url = atom ? atomLink(raw.link) : textOf(raw.link) || atomLink(raw.link);
  const guid = textOf(raw.guid) || textOf(raw.id) || url;
  // Some feeds only put the article address in a permalink guid.
  if (!url && /^https?:\/\//i.test(guid)) url = guid;
  url = decodeEntities(url).trim();
  if (!title || !/^https?:\/\//i.test(url)) return null;
  const summaryHtml = textOf(raw.description) || textOf(raw.summary) || textOf(raw.encoded) || textOf(raw.content);
  const summary = summaryHtml ? htmlToText(summaryHtml) : "";
  const published =
    parseDate(textOf(raw.pubDate)) ?? parseDate(textOf(raw.date)) ?? parseDate(textOf(raw.published)) ?? parseDate(textOf(raw.updated));
  return { guid: guid.trim() || url, url, title, summary: summary || null, publishedAt: published };
}

/** Throws if the text isn't an RSS or Atom feed. */
export function parseFeed(xml: string): ParsedFeed {
  let doc: Record<string, unknown>;
  try {
    doc = parser.parse(xml) as Record<string, unknown>;
  } catch {
    throw new Error("This address doesn't return a readable RSS or Atom feed.");
  }

  const rss = doc.rss as Record<string, unknown> | undefined;
  const rdf = doc.RDF as Record<string, unknown> | undefined;
  const atom = doc.feed as Record<string, unknown> | undefined;

  if (rss || rdf) {
    const channel = (asArray((rss ?? rdf)!.channel as Record<string, unknown>)[0] ?? {}) as Record<string, unknown>;
    const rawItems = asArray((rss ? channel.item : rdf!.item) as Record<string, unknown>[]);
    return {
      title: htmlToText(textOf(channel.title), 200) || null,
      siteUrl: textOf(channel.link) || atomLink(channel.link) || null,
      items: rawItems.map((i) => toItem(i, false)).filter((i): i is ParsedItem => i !== null),
    };
  }
  if (atom) {
    return {
      title: htmlToText(textOf(atom.title), 200) || null,
      siteUrl: atomLink(atom.link) || null,
      items: asArray(atom.entry as Record<string, unknown>[])
        .map((i) => toItem(i, true))
        .filter((i): i is ParsedItem => i !== null),
    };
  }
  throw new Error("This address doesn't return an RSS or Atom feed. Check that it's the feed link, not the website.");
}
