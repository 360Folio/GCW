import { timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { writeAudit } from "@/lib/audit";
import { checkAllFeeds } from "@/lib/feeds/intake";

/*
 * Checks every trusted feed. Called by the Hostinger cron job, e.g. hourly:
 *
 *   curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://globalconflictwatch.com/api/jobs/fetch-feeds
 *
 * Only reads feeds and groups items; it never calls the AI or publishes.
 */

function authorised(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32 || !header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(request: Request) {
  await connection();
  if (!authorised(request.headers.get("authorization"))) {
    return Response.json({ error: "unauthorised" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const run = await checkAllFeeds();
  const added = run.results.reduce((n, r) => n + r.newItems, 0);
  const failed = run.results.filter((r) => !r.ok).map((r) => ({ feed: r.name, problem: r.message }));
  if (run.ran) {
    await writeAudit({ actorId: null, action: "feeds.check", entityType: "feed", entityId: "all", details: { feeds: run.results.length, added, failed: failed.length, by: "cron" } });
  }
  return Response.json(
    { ran: run.ran, feeds: run.results.length, newItems: added, failed },
    { status: run.ran ? 200 : 409, headers: { "Cache-Control": "no-store" } },
  );
}
