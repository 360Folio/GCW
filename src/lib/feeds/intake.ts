import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { getDb, getPool } from "@/db";
import { feedItems, feeds, intakeGroups } from "@/db/schema";
import { FetchProblem, safeFetch } from "@/lib/safe-fetch";
import { bestGroup, keywordsOf } from "./group";
import { parseFeed, type ParsedFeed } from "./parse";

/*
 * Reads the trusted feeds, stores new items and groups items about the same
 * event. Runs when the editor presses "Check feeds now" and from the
 * scheduled job (/api/jobs/fetch-feeds). Nothing here uses the AI.
 */

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const feedUrlHash = (url: string) => sha256(url.trim());

const ITEM_MAX_AGE_DAYS = 3; // older items in a feed are ignored
const GROUP_WINDOW_HOURS = 48; // items join groups updated within this time
const KEEP_DAYS = 14; // undrafted groups and their items are removed after this

const ACCEPT = "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5";

/** Downloads and reads a feed address, for checking it before it is added. */
export async function previewFeed(url: string): Promise<ParsedFeed> {
  const res = await safeFetch(url, { accept: ACCEPT });
  return parseFeed(res.text);
}

type FeedRow = typeof feeds.$inferSelect;
export type CheckResult = { feedId: string; name: string; ok: boolean; newItems: number; message?: string };

export async function checkFeed(feed: FeedRow): Promise<CheckResult> {
  const db = getDb();
  const now = new Date();
  try {
    const res = await safeFetch(feed.url, {
      accept: ACCEPT,
      headers: {
        ...(feed.etag ? { "if-none-match": feed.etag } : {}),
        ...(feed.lastModified ? { "if-modified-since": feed.lastModified } : {}),
      },
    });
    let added = 0;
    if (res.status !== 304) {
      const parsed = parseFeed(res.text);
      added = await storeItems(feed.id, parsed);
    }
    await db
      .update(feeds)
      .set({
        lastCheckedAt: now,
        lastOkAt: now,
        lastError: null,
        failures: 0,
        etag: res.headers.get("etag")?.slice(0, 255) ?? feed.etag,
        lastModified: res.headers.get("last-modified")?.slice(0, 100) ?? feed.lastModified,
      })
      .where(eq(feeds.id, feed.id));
    return { feedId: feed.id, name: feed.name, ok: true, newItems: added };
  } catch (error) {
    const message = error instanceof FetchProblem || error instanceof Error ? error.message : "Unknown problem";
    if (!(error instanceof FetchProblem) && !(error instanceof Error && /feed/i.test(error.message))) console.error("feed check failed", feed.url, error);
    await db
      .update(feeds)
      .set({ lastCheckedAt: now, lastError: message.slice(0, 1000), failures: sql`${feeds.failures} + 1` })
      .where(eq(feeds.id, feed.id));
    return { feedId: feed.id, name: feed.name, ok: false, newItems: 0, message };
  }
}

async function storeItems(feedId: string, parsed: ParsedFeed): Promise<number> {
  const db = getDb();
  const now = Date.now();
  const oldest = now - ITEM_MAX_AGE_DAYS * 86_400_000;

  const candidates = parsed.items
    .map((i) => ({ ...i, publishedAt: i.publishedAt && i.publishedAt.getTime() <= now + 3_600_000 ? i.publishedAt : new Date(now), guidHash: sha256(i.guid) }))
    .filter((i) => i.publishedAt.getTime() >= oldest)
    .slice(0, 100);
  if (!candidates.length) return 0;

  const existing = await db
    .select({ h: feedItems.guidHash })
    .from(feedItems)
    .where(and(eq(feedItems.feedId, feedId), inArray(feedItems.guidHash, candidates.map((c) => c.guidHash))));
  const seen = new Set(existing.map((e) => e.h));
  const fresh = candidates.filter((c) => !seen.has(c.guidHash) && (seen.add(c.guidHash), true));
  if (!fresh.length) return 0;

  // Groups that later items can still join.
  const since = new Date(now - GROUP_WINDOW_HOURS * 3_600_000);
  const groups = (
    await db
      .select({ id: intakeGroups.id, keywords: intakeGroups.keywords, latestAt: intakeGroups.latestAt })
      .from(intakeGroups)
      .where(gte(intakeGroups.latestAt, since))
  ).map((g) => ({ ...g, keywords: g.keywords ?? [] }));

  for (const item of fresh.sort((a, b) => a.publishedAt.getTime() - b.publishedAt.getTime())) {
    const keywords = keywordsOf(item.title);
    let group = bestGroup(keywords, groups);
    if (group) {
      const latestAt = item.publishedAt > group.latestAt ? item.publishedAt : group.latestAt;
      await db
        .update(intakeGroups)
        .set({ itemCount: sql`${intakeGroups.itemCount} + 1`, latestAt })
        .where(eq(intakeGroups.id, group.id));
      group.latestAt = latestAt;
    } else {
      group = { id: randomUUID(), keywords, latestAt: item.publishedAt };
      await db.insert(intakeGroups).values({
        id: group.id,
        title: item.title,
        keywords,
        itemCount: 1,
        latestAt: item.publishedAt,
      });
      groups.push(group);
    }
    await db.insert(feedItems).values({
      id: randomUUID(),
      feedId,
      guidHash: item.guidHash,
      url: item.url.slice(0, 2048),
      title: item.title.slice(0, 500),
      summary: item.summary,
      publishedAt: item.publishedAt,
      groupId: group.id,
    });
  }
  return fresh.length;
}

/** Removes old groups that were never drafted, and their items. */
async function prune() {
  const db = getDb();
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86_400_000);
  await db.delete(intakeGroups).where(and(inArray(intakeGroups.status, ["new", "dismissed"]), lt(intakeGroups.latestAt, cutoff)));
  await db.delete(feedItems).where(lt(feedItems.publishedAt, cutoff));
}

export type RunResult = { ran: boolean; results: CheckResult[] };

/**
 * Checks every active feed (4 at a time). A database lock makes sure the
 * button and the scheduled job never run at the same time.
 */
export async function checkAllFeeds(): Promise<RunResult> {
  const pool = getPool();
  const conn = await pool.getConnection();
  try {
    const [rows] = await conn.query("SELECT GET_LOCK('gcw_feed_check', 0) AS got");
    if ((rows as { got: number }[])[0]?.got !== 1) return { ran: false, results: [] };
    try {
      const active = await getDb().select().from(feeds).where(eq(feeds.active, true));
      const results: CheckResult[] = [];
      for (let i = 0; i < active.length; i += 4) {
        results.push(...(await Promise.all(active.slice(i, i + 4).map(checkFeed))));
      }
      await prune();
      return { ran: true, results };
    } finally {
      await conn.query("SELECT RELEASE_LOCK('gcw_feed_check')");
    }
  } finally {
    conn.release();
  }
}
