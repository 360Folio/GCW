import type { Metadata } from "next";
import Link from "next/link";
import { checkAllFeedsNow, draftGroupWithAi, setGroupStatus } from "@/app/admin/actions/intake";
import { requireAdmin } from "@/lib/admin-session";
import { getAiSettings } from "@/lib/ai/config";
import { hostOf, utcLabel } from "@/lib/editorial";
import { groupCounts, isGroupStatus, lastFeedCheck, listGroups, type GroupStatus } from "@/lib/intake-data";
import { ActionForm } from "../../_ui/action-form";
import { Badge, btn, btnPrimary, Card, Empty, PageTitle, Tabs } from "../../_ui/ui";

export const metadata: Metadata = { title: "Incoming" };

const TABS: { key: GroupStatus; label: string }[] = [
  { key: "new", label: "New" },
  { key: "drafted", label: "Drafted" },
  { key: "dismissed", label: "Dismissed" },
];

export default async function IncomingPage({ searchParams }: PageProps<"/admin/intake">) {
  await requireAdmin();
  const sp = await searchParams;
  const show: GroupStatus = isGroupStatus(sp.show) ? sp.show : "new";
  const [groups, counts, lastCheck, ai] = await Promise.all([listGroups(show), groupCounts(), lastFeedCheck(), getAiSettings()]);

  return (
    <>
      <PageTitle
        kicker={
          <>
            Reports from your <Link href="/admin/feeds" className="underline underline-offset-2">trusted feeds</Link>, grouped by event. Last checked:{" "}
            {lastCheck ? utcLabel(lastCheck) : "never"}.
          </>
        }
        actions={
          <ActionForm action={checkAllFeedsNow} pendingText="Checking feeds…" className="flex flex-col items-end gap-1">
            <button className={btnPrimary}>Check feeds now</button>
          </ActionForm>
        }
      >
        Incoming
      </PageTitle>

      {!ai ? (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          To draft stories with AI, connect an AI provider on the <Link href="/admin/settings" className="font-medium underline">Settings</Link> page.
        </p>
      ) : null}

      <Tabs current={show} items={TABS.map((t) => ({ ...t, href: `/admin/intake?show=${t.key}`, count: counts[t.key] }))} />

      {groups.length ? (
        <ul className="space-y-3">
          {groups.map((g) => (
            <li key={g.id}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-[min(100%,16rem)] flex-1">
                    <h2 className="font-semibold break-words" dir="auto">
                      {g.title}
                    </h2>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                      <Badge tone={g.itemCount >= 3 ? "blue" : "grey"}>
                        {g.itemCount} report{g.itemCount === 1 ? "" : "s"}
                      </Badge>
                      <span>latest {utcLabel(g.latestAt)}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-start gap-2">
                    {g.status === "new" ? (
                      <>
                        <ActionForm action={draftGroupWithAi.bind(null, g.id)} pendingText="Drafting… this can take a minute or two." className="max-w-56">
                          <button className={btnPrimary} disabled={!ai}>
                            Draft with AI
                          </button>
                        </ActionForm>
                        <ActionForm action={setGroupStatus.bind(null, g.id)}>
                          <button name="intent" value="dismiss" className={btn}>
                            Dismiss
                          </button>
                        </ActionForm>
                      </>
                    ) : g.status === "dismissed" ? (
                      <ActionForm action={setGroupStatus.bind(null, g.id)}>
                        <button name="intent" value="restore" className={btn}>
                          Move back to New
                        </button>
                      </ActionForm>
                    ) : g.storyId ? (
                      <Link href={`/admin/stories/${g.storyId}`} className={btn}>
                        Open the story
                      </Link>
                    ) : (
                      <Badge>Story deleted</Badge>
                    )}
                  </div>
                </div>
                <ul className="mt-3 space-y-2 border-t border-neutral-100 pt-3 text-sm">
                  {g.items.slice(0, 8).map((it) => (
                    <li key={it.id} className="min-w-0">
                      <span className="font-medium text-neutral-700">{it.publisher}</span>
                      <span className="text-neutral-400"> · {utcLabel(it.publishedAt)}</span>
                      <a href={it.url} target="_blank" rel="noopener noreferrer" className="block break-words text-neutral-900 hover:underline" dir="auto">
                        {it.title}
                      </a>
                      {it.summary ? (
                        <p className="line-clamp-2 text-neutral-600" dir="auto">
                          {it.summary}
                        </p>
                      ) : null}
                      <span className="text-xs text-neutral-400">{hostOf(it.url)}</span>
                    </li>
                  ))}
                  {g.items.length > 8 ? <li className="text-xs text-neutral-500">and {g.items.length - 8} more</li> : null}
                </ul>
                {g.status === "drafted" && g.storyTitle ? <p className="mt-3 text-sm text-neutral-600">Story: {g.storyTitle}</p> : null}
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <Empty>
            {show === "new" ? (
              <>
                Nothing new. Add feeds on the <Link href="/admin/feeds" className="underline">Feeds</Link> page, then press “Check feeds now”.
              </>
            ) : (
              "Nothing here."
            )}
          </Empty>
        </Card>
      )}
    </>
  );
}
