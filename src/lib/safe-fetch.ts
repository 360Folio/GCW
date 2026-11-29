import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/*
 * Fetches feeds and articles from the open web. Addresses come from feeds,
 * so this refuses anything on the server's own network (localhost, private
 * ranges, cloud metadata), follows at most 5 redirects (each one checked),
 * stops after a time limit and reads at most `maxBytes`.
 */

export class FetchProblem extends Error {}

const USER_AGENT = "GlobalConflictWatch/1.0 (+https://globalconflictwatch.com; news feed reader)";

function privateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function privateIp(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return privateV4(mapped[1]);
  return v6 === "::" || v6 === "::1" || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6);
}

async function assertPublic(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new FetchProblem("Only http and https addresses can be read.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal")) {
    throw new FetchProblem("Addresses on the server's own network can't be used.");
  }
  let addresses: { address: string }[];
  try {
    addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  } catch {
    throw new FetchProblem(`Couldn't find the website “${host}”. Check the address.`);
  }
  if (addresses.some((a) => privateIp(a.address))) {
    throw new FetchProblem("Addresses on the server's own network can't be used.");
  }
}

export type FetchedText = { status: number; url: string; headers: Headers; text: string };

export async function safeFetch(
  input: string,
  { maxBytes = 5_000_000, timeoutMs = 20_000, headers = {} as Record<string, string>, accept = "*/*" } = {},
): Promise<FetchedText> {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new FetchProblem("That isn't a valid web address.");
  }
  const signal = AbortSignal.timeout(timeoutMs);

  for (let hop = 0; hop <= 5; hop++) {
    await assertPublic(url);
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal,
        headers: { "user-agent": USER_AGENT, accept, ...headers },
      });
    } catch (error) {
      if (signal.aborted) throw new FetchProblem("The website took too long to answer.");
      throw new FetchProblem(`Couldn't connect to ${url.hostname}${(error as { cause?: { code?: string } }).cause?.code ? ` (${(error as { cause: { code: string } }).cause.code})` : ""}.`);
    }

    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      await res.body?.cancel();
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    if (res.status === 304) return { status: 304, url: url.href, headers: res.headers, text: "" };
    if (!res.ok) {
      await res.body?.cancel();
      throw new FetchProblem(`The website answered “${res.status} ${res.statusText || "error"}”.`);
    }

    // Read up to maxBytes, then stop.
    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel();
          throw new FetchProblem("The page is too large to read.");
        }
        chunks.push(value);
      }
    }
    const charset = /charset=([\w-]+)/i.exec(res.headers.get("content-type") ?? "")?.[1] ?? "utf-8";
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(charset);
    } catch {
      decoder = new TextDecoder("utf-8");
    }
    return { status: res.status, url: url.href, headers: res.headers, text: decoder.decode(Buffer.concat(chunks)) };
  }
  throw new FetchProblem("The address redirects too many times.");
}

// Site furniture that shows up in <p> tags: sign-in prompts, cookie and
// video notices, newsletter and membership pitches.
const BOILERPLATE =
  /\b(cookies?|subscribe|subscription|newsletter|sign (up|in)|log(ged)? in|bookmark|membership|advert|javascript|your browser|browser extension|refresh the page|enable .*tracking|video player|all rights reserved|copyright|follow us|download (our|the) app)\b/i;

/** The readable paragraphs of a news article page, best effort. */
export function articleText(html: string, maxLength = 8000): string {
  let body = html
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|figure|figcaption)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  // Prefer the page's main <article>, which leaves out "related stories" and live blogs around it.
  const articles = [...body.matchAll(/<article[\s>][\s\S]*?<\/article>/gi)].map((m) => m[0]);
  const main = articles.sort((a, b) => b.length - a.length)[0];
  if (main && main.length > 2000) body = main;
  const paragraphs = [...body.matchAll(/<p[\s>][\s\S]*?<\/p>/gi)]
    .map((m) =>
      m[0]
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&#x27;|&rsquo;|&#8217;/g, "’")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter((p) => p.length >= 60 && !BOILERPLATE.test(p)); // skip captions, bylines, buttons, site furniture
  const text = paragraphs.join("\n\n");
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}
