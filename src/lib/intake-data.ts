import "server-only";
import { count, desc, eq, inArray, max, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { feedItems, feeds, GROUP_STATUS, intakeGroups, storyTranslations } from "@/db/schema";

/* What the Incoming and Feeds screens read. Never cached. */

export type GroupStatus = (typeof GROUP_STATUS)[number];
export const isGroupStatus = (v: unknown): v is GroupStatus => GROUP_STATUS.includes(v as GroupStatus);

export async function groupCounts(): Promise<Record<GroupStatus, number>> {
  const rows = await getDb().select({ status: intakeGroups.status, n: count() }).from(intakeGroups).groupBy(intakeGroups.status);
  const out = { new: 0, drafted: 0, dismissed: 0 };
  for (const r of rows) out[r.status] = r.n;
  return out;
}

const PAGE = 40;

/** Groups with their items, busiest and newest first. */
export async function listGroups(status: GroupStatus) {
  const db = getDb();
  const groups = await db
    .select({
      id: intakeGroups.id,
      title: intakeGroups.title,
      itemCount: intakeGroups.itemCount,
      latestAt: intakeGroups.latestAt,
      status: intakeGroups.status,
      storyId: intakeGroups.storyId,
      storyTitle: storyTranslations.title,
    })
    .from(intakeGroups)
    .leftJoin(storyTranslations, sql`${storyTranslations.storyId} = ${intakeGroups.storyId} AND ${storyTranslations.locale} = 'en'`)
    .where(eq(intakeGroups.status, status))
    // Newest first, but a group several outlets report on rises above a lone item from the same hour.
    .orderBy(desc(sql`DATE_FORMAT(${intakeGroups.latestAt}, '%Y-%m-%d %H')`), desc(intakeGroups.itemCount), desc(intakeGroups.latestAt))
    .limit(PAGE);
  if (!groups.length) return [];

  const items = await db
    .select({
      groupId: feedItems.groupId,
      id: feedItems.id,
      title: feedItems.title,
      url: feedItems.url,
      summary: feedItems.summary,
      publishedAt: feedItems.publishedAt,
      publisher: feeds.name,
    })
    .from(feedItems)
    .innerJoin(feeds, eq(feeds.id, feedItems.feedId))
    .where(inArray(feedItems.groupId, groups.map((g) => g.id)))
    .orderBy(desc(feedItems.publishedAt));

  return groups.map((g) => ({ ...g, items: items.filter((i) => i.groupId === g.id) }));
}

export async function listFeedsAdmin() {
  const db = getDb();
  const [rows, counts] = await Promise.all([
    db.select().from(feeds).orderBy(feeds.name),
    db.select({ feedId: feedItems.feedId, n: count(), newest: max(feedItems.publishedAt) }).from(feedItems).groupBy(feedItems.feedId),
  ]);
  const byFeed = new Map(counts.map((c) => [c.feedId, c]));
  return rows.map((f) => ({ ...f, itemCount: byFeed.get(f.id)?.n ?? 0, newestItem: byFeed.get(f.id)?.newest ?? null }));
}

export async function lastFeedCheck(): Promise<Date | null> {
  const [row] = await getDb().select({ at: max(feeds.lastCheckedAt) }).from(feeds);
  return row?.at ? new Date(row.at) : null;
}
