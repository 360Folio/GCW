import type { Metadata } from "next";
import Link from "next/link";
import { STORY_KIND, type StoryKind } from "@/db/schema";
import { listStories, storyCounts, type StoryFilter } from "@/lib/admin-data";
import { KIND_LABEL } from "@/lib/editorial";
import { requireAdmin } from "@/lib/admin-session";
import { StoryTable } from "../../_ui/story-table";
import { btn, btnPrimary, Card, input, PageTitle, Tabs } from "../../_ui/ui";

export const metadata: Metadata = { title: "Stories" };

const FILTERS: { key: StoryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "draft", label: "Drafts" },
  { key: "in_review", label: "In review" },
  { key: "approved", label: "Ready" },
  { key: "published", label: "Published" },
  { key: "scheduled", label: "Scheduled" },
  { key: "urdu", label: "Urdu to approve" },
  { key: "rejected", label: "Rejected" },
];

export default async function StoriesPage({ searchParams }: PageProps<"/admin/stories">) {
  await requireAdmin();
  const sp = await searchParams;
  const status = (FILTERS.find((f) => f.key === sp.status)?.key ?? "all") as StoryFilter;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const kind = (STORY_KIND as readonly string[]).includes(String(sp.type)) ? (sp.type as StoryKind) : undefined;
  const [rows, counts] = await Promise.all([listStories(status, q, 100, kind), storyCounts()]);
  const href = (key: string) =>
    `/admin/stories?${new URLSearchParams({ ...(key !== "all" ? { status: key } : {}), ...(q ? { q } : {}), ...(kind ? { type: kind } : {}) })}`;

  return (
    <>
      <PageTitle
        actions={
          <Link href="/admin/stories/new" className={btnPrimary}>
            New story
          </Link>
        }
      >
        Stories
      </PageTitle>
      <form action="/admin/stories" className="mb-4 flex max-w-xl flex-wrap gap-2" role="search">
        {status !== "all" ? <input type="hidden" name="status" value={status} /> : null}
        <input name="q" defaultValue={q} placeholder="Find by headline or address" aria-label="Find a story" className={`${input} !mt-0 min-w-0 flex-1`} />
        <select name="type" defaultValue={kind ?? ""} aria-label="Type" className={`${input} !mt-0 w-auto`}>
          <option value="">All types</option>
          {STORY_KIND.map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
        <button className={btn}>Find</button>
      </form>
      <Tabs current={status} items={FILTERS.map((f) => ({ key: f.key, label: f.label, href: href(f.key), count: counts[f.key] }))} />
      <Card>
        <StoryTable rows={rows} empty={q ? `No stories match “${q}”.` : "No stories here."} />
        {rows.length === 100 ? <p className="mt-3 text-xs text-neutral-500">Showing the 100 most recently changed. Use Find to narrow down.</p> : null}
      </Card>
    </>
  );
}
