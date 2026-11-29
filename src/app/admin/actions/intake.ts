"use server";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { feeds, intakeGroups } from "@/db/schema";
import { checked, done, fail, guard, text, type ActionResult } from "@/lib/admin-guard";
import { draftStoryFromGroup, DraftProblem } from "@/lib/ai/draft";
import { explainAiError } from "@/lib/ai/config";
import { isHttpUrl } from "@/lib/editorial";
import { checkAllFeeds, checkFeed, feedUrlHash, previewFeed } from "@/lib/feeds/intake";
import { FetchProblem } from "@/lib/safe-fetch";

/*
 * Trusted feeds and the Incoming list. Adding a feed reads it first, so a
 * wrong address is caught straight away.
 */

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function addFeed(fd: FormData): Promise<ActionResult> {
  const { log } = await guard();
  const url = text(fd, "url");
  if (!isHttpUrl(url)) return fail("Paste the feed's full address, starting with https://");
  if (url.length > 2048) return fail("That address is too long.");
  const urlHash = feedUrlHash(url);
  const [dupe] = await getDb().select({ name: feeds.name }).from(feeds).where(eq(feeds.urlHash, urlHash)).limit(1);
  if (dupe) return fail(`This feed is already in your list as “${dupe.name}”.`);

  let title: string | null;
  let siteUrl: string | null;
  try {
    const parsed = await previewFeed(url);
    title = parsed.title;
    siteUrl = parsed.siteUrl && isHttpUrl(parsed.siteUrl) ? parsed.siteUrl : null;
  } catch (error) {
    if (error instanceof FetchProblem || error instanceof Error) return fail(`Couldn't add it: ${error.message}`);
    throw error;
  }

  const name = (text(fd, "name") || title || new URL(url).hostname).slice(0, 200);
  const id = randomUUID();
  await getDb().insert(feeds).values({ id, url, urlHash, name, siteUrl: siteUrl?.slice(0, 2048) ?? null });
  const [row] = await getDb().select().from(feeds).where(eq(feeds.id, id));
  const result = await checkFeed(row);
  await log({ action: "feed.add", entityType: "feed", entityId: id, details: { url, name } });
  refresh();
  return done(`Added “${name}”: ${plural(result.newItems, "item")} from the last 3 days.`);
}

export async function updateFeed(id: string, fd: FormData): Promise<ActionResult> {
  const { log } = await guard();
  const [feed] = await getDb().select().from(feeds).where(eq(feeds.id, id)).limit(1);
  if (!feed) return fail("This feed no longer exists.");
  const intent = text(fd, "intent");

  if (intent === "check") {
    const r = await checkFeed(feed);
    refresh();
    return r.ok ? done(`Checked: ${plural(r.newItems, "new item")}.`) : fail(`Couldn't read it: ${r.message}`);
  }
  if (intent === "pause" || intent === "resume") {
    await getDb().update(feeds).set({ active: intent === "resume" }).where(eq(feeds.id, id));
    await log({ action: `feed.${intent}`, entityType: "feed", entityId: id, details: { name: feed.name } });
    refresh();
    return done(intent === "pause" ? "Paused. It won't be checked until you resume it." : "Resumed.");
  }
  if (intent === "delete") {
    if (!checked(fd, "confirm")) return fail("Tick the box to confirm.");
    await getDb().delete(feeds).where(eq(feeds.id, id));
    await log({ action: "feed.delete", entityType: "feed", entityId: id, details: { name: feed.name, url: feed.url } });
    refresh();
    return done("Removed.");
  }
  return fail("Unknown action.");
}

export async function checkAllFeedsNow(): Promise<ActionResult> {
  const { log } = await guard();
  const run = await checkAllFeeds();
  if (!run.ran) return fail("A feed check is already running. Try again in a minute.");
  const added = run.results.reduce((n, r) => n + r.newItems, 0);
  const failed = run.results.filter((r) => !r.ok);
  await log({ action: "feeds.check", entityType: "feed", entityId: "all", details: { feeds: run.results.length, added, failed: failed.length } });
  refresh();
  if (!run.results.length) return fail("There are no active feeds. Add some on the Feeds page.");
  const msg = `Checked ${plural(run.results.length, "feed")}: ${plural(added, "new item")}.`;
  return failed.length ? fail(`${msg} ${plural(failed.length, "feed")} couldn't be read: ${failed.map((f) => f.name).join(", ")}.`) : done(msg);
}

export async function setGroupStatus(id: string, fd: FormData): Promise<ActionResult> {
  await guard();
  const intent = text(fd, "intent");
  if (intent !== "dismiss" && intent !== "restore") return fail("Unknown action.");
  const [group] = await getDb().select({ status: intakeGroups.status }).from(intakeGroups).where(eq(intakeGroups.id, id)).limit(1);
  if (!group) return fail("This item no longer exists.");
  if (group.status === "drafted") return fail("This was already drafted into a story.");
  await getDb()
    .update(intakeGroups)
    .set({ status: intent === "dismiss" ? "dismissed" : "new" })
    .where(eq(intakeGroups.id, id));
  refresh();
  return done(intent === "dismiss" ? "Dismissed." : "Moved back to New.");
}

export async function draftGroupWithAi(id: string): Promise<ActionResult> {
  const { session, log } = await guard();
  let storyId: string;
  let flagged = 0;
  let total = 0;
  try {
    ({ storyId, flagged, claims: total } = await draftStoryFromGroup(id));
  } catch (error) {
    if (error instanceof DraftProblem) return fail(error.message);
    return fail(explainAiError(error));
  }
  await log({
    action: "story.ai_draft",
    entityType: "story",
    entityId: storyId,
    details: { group: id, claims: total, flagged, by: session.user.email },
  });
  redirect(`/admin/stories/${storyId}?drafted=1`);
}
