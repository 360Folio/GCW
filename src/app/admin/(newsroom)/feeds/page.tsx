import type { Metadata } from "next";
import { addFeed, updateFeed } from "@/app/admin/actions/intake";
import { requireAdmin } from "@/lib/admin-session";
import { utcLabel } from "@/lib/editorial";
import { listFeedsAdmin } from "@/lib/intake-data";
import { feedUrlHash } from "@/lib/feeds/intake";
import { SUGGESTED_FEEDS } from "@/lib/feeds/suggested";
import { ActionForm } from "../../_ui/action-form";
import { Badge, btn, btnDanger, btnPrimary, Card, Empty, Field, input, PageTitle } from "../../_ui/ui";

export const metadata: Metadata = { title: "Feeds" };

export default async function FeedsPage() {
  await requireAdmin();
  const list = await listFeedsAdmin();
  const added = new Set(list.map((f) => f.urlHash));
  const suggestions = SUGGESTED_FEEDS.map((g) => ({ ...g, feeds: g.feeds.filter((f) => !added.has(feedUrlHash(f.url))) })).filter(
    (g) => g.feeds.length,
  );

  return (
    <>
      <PageTitle kicker="Only these sources are read. Their reports appear in Incoming, grouped by event.">Trusted feeds</PageTitle>

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0 space-y-6">
          <Card title={`Your feeds (${list.length})`}>
            {list.length ? (
              <ul className="divide-y divide-neutral-100">
                {list.map((f) => (
                  <li key={f.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{f.name}</span>
                          {!f.active ? (
                            <Badge>Paused</Badge>
                          ) : f.lastError ? (
                            <Badge tone="red">Not working</Badge>
                          ) : f.lastOkAt ? (
                            <Badge tone="green">Working</Badge>
                          ) : (
                            <Badge>Not checked yet</Badge>
                          )}
                        </div>
                        <a href={f.url} target="_blank" rel="noopener noreferrer" className="block text-xs break-all text-neutral-500 hover:underline">
                          {f.url}
                        </a>
                        <p className="mt-1 text-xs text-neutral-500">
                          {f.itemCount} item{f.itemCount === 1 ? "" : "s"} kept
                          {f.newestItem ? ` · newest ${utcLabel(new Date(f.newestItem))}` : ""}
                          {f.lastCheckedAt ? ` · checked ${utcLabel(f.lastCheckedAt)}` : ""}
                        </p>
                        {f.lastError ? (
                          <p className="mt-1 text-xs text-red-700">
                            {f.lastError}
                            {f.failures > 1 ? ` (failed ${f.failures} times in a row)` : ""}
                          </p>
                        ) : null}
                      </div>
                      <ActionForm action={updateFeed.bind(null, f.id)} className="flex flex-col items-end gap-1">
                        <div className="flex flex-wrap justify-end gap-2">
                          <button name="intent" value="check" className={btn}>
                            Check now
                          </button>
                          <button name="intent" value={f.active ? "pause" : "resume"} className={btn}>
                            {f.active ? "Pause" : "Resume"}
                          </button>
                        </div>
                        <details className="text-sm">
                          <summary className="cursor-pointer text-right text-neutral-500">Remove…</summary>
                          <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                            <label className="flex items-center gap-2">
                              <input type="checkbox" name="confirm" className="size-4" />
                              Yes, remove it and its items
                            </label>
                            <button name="intent" value="delete" className={btnDanger}>
                              Remove
                            </button>
                          </div>
                        </details>
                      </ActionForm>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No feeds yet. Add one with its RSS link, or pick from the suggestions.</Empty>
            )}
          </Card>

          {suggestions.length ? (
            <Card title="Suggested feeds">
              <p className="mb-3 text-sm text-neutral-600">
                A starting list. Each one is checked when you add it. Reuters and AP don’t offer public feeds.
              </p>
              <div className="space-y-5">
                {suggestions.map((g) => (
                  <section key={g.group}>
                    <h3 className="mb-2 text-sm font-semibold text-neutral-700">{g.group}</h3>
                    <ul className="divide-y divide-neutral-100">
                      {g.feeds.map((s) => (
                        <li key={s.url}>
                          <ActionForm action={addFeed} pendingText="Reading the feed…" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                            <input type="hidden" name="url" value={s.url} />
                            <input type="hidden" name="name" value={s.name} />
                            <div className="min-w-0">
                              <span className="font-medium">{s.name}</span>
                              <span className="text-sm text-neutral-500"> · {s.note}</span>
                            </div>
                            <button className={btn}>Add</button>
                          </ActionForm>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </Card>
          ) : null}
        </div>

        <Card title="Add a feed" className="self-start">
          <ActionForm action={addFeed} resetOnSuccess pendingText="Reading the feed…" className="space-y-3">
            <Field label="Feed link (RSS or Atom)" hint="Usually ends in /rss, /feed or .xml. Look for an RSS icon or “RSS” link on the news site.">
              <input name="url" type="url" required inputMode="url" placeholder="https://example.com/rss" className={input} />
            </Field>
            <Field label="Name (optional)" hint="Leave blank to use the feed’s own name.">
              <input name="name" maxLength={200} className={input} />
            </Field>
            <button className={btnPrimary}>Check and add</button>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
