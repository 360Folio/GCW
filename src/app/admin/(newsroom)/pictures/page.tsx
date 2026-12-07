import type { Metadata } from "next";
import { deletePicture, updatePicture } from "@/app/admin/actions/pictures";
import { requireAdmin } from "@/lib/admin-session";
import { utcLabel } from "@/lib/editorial";
import { listLibrary, usageCounts } from "@/lib/media-library";
import { smallVersion } from "@/lib/media-url";
import { ActionForm } from "../../_ui/action-form";
import { PictureUploader } from "../../_ui/picture-uploader";
import { Badge, btn, Card, ConfirmDelete, Empty, Field, input, PageTitle } from "../../_ui/ui";

export const metadata: Metadata = { title: "Pictures" };

export default async function PicturesPage({ searchParams }: PageProps<"/admin/pictures">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const pictures = await listLibrary(q);
  const used = await usageCounts(pictures.map((p) => p.url));
  const urdu = `${input} font-urdu leading-loose`;

  return (
    <>
      <PageTitle kicker="Every picture you upload, ready to reuse in any story.">Pictures</PageTitle>

      <Card title="Upload" className="mb-6">
        <PictureUploader />
        <p className="mt-3 text-xs text-neutral-500">
          Use only pictures you have the right to publish. Each one is checked, made smaller and stripped of hidden data
          such as GPS location. Then describe it below, in English and Urdu.
        </p>
      </Card>

      <form action="/admin/pictures" className="mb-4 flex max-w-md gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Find by description, caption or credit" aria-label="Find a picture" className={`${input} !mt-0`} />
        <button className={btn}>Find</button>
      </form>

      {pictures.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {pictures.map((p) => {
            const n = used.get(p.url) ?? 0;
            return (
              <li key={p.id}>
                <Card>
                  <div className="flex flex-wrap gap-4">
                    <a href={p.url} target="_blank" rel="noopener" className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={smallVersion(p.url)} alt={p.altEn ?? ""} loading="lazy" className="h-32 w-44 rounded border border-neutral-200 bg-neutral-50 object-cover" />
                    </a>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="break-words font-medium">{p.altEn || <span className="text-amber-700">Not described yet</span>}</p>
                      <p className="mt-1 flex flex-wrap gap-1.5 text-xs text-neutral-500">
                        {n ? <Badge tone="blue">Used in {n} {n === 1 ? "story" : "stories"}</Badge> : <Badge>Not used</Badge>}
                        {p.width && p.height ? <span>{p.width}×{p.height}</span> : null}
                        <span>{utcLabel(p.createdAt)}</span>
                      </p>
                      {p.credit ? <p className="mt-1 text-xs text-neutral-600">Credit: {p.credit}</p> : null}
                    </div>
                  </div>
                  <details className="mt-3 border-t border-neutral-100 pt-3">
                    <summary className="cursor-pointer text-sm font-medium select-none">Edit description, caption and credit</summary>
                    <ActionForm action={updatePicture.bind(null, p.id)} className="mt-3 space-y-3">
                      <Field label="What it shows (English)" hint="For readers who can’t see it. One or two plain sentences.">
                        <textarea name="altEn" rows={2} maxLength={1000} defaultValue={p.altEn ?? ""} className={input} />
                      </Field>
                      <Field label="What it shows (Urdu)">
                        <textarea name="altUr" rows={2} maxLength={1000} defaultValue={p.altUr ?? ""} dir="rtl" lang="ur" className={urdu} />
                      </Field>
                      <Field label="Caption (English)" hint="Optional. Shown under the picture inside a story.">
                        <input name="captionEn" maxLength={500} defaultValue={p.captionEn ?? ""} className={input} />
                      </Field>
                      <Field label="Caption (Urdu)">
                        <input name="captionUr" maxLength={500} defaultValue={p.captionUr ?? ""} dir="rtl" lang="ur" className={urdu} />
                      </Field>
                      <Field label="Credit">
                        <input name="credit" maxLength={255} defaultValue={p.credit ?? ""} className={input} />
                      </Field>
                      <button className={btn}>Save</button>
                    </ActionForm>
                    {n === 0 ? (
                      <ActionForm action={deletePicture.bind(null, p.id)} className="mt-4 border-t border-neutral-100 pt-3">
                        <ConfirmDelete label="Delete picture" what="this picture" />
                      </ActionForm>
                    ) : (
                      <p className="mt-4 border-t border-neutral-100 pt-3 text-xs text-neutral-500">It can be deleted once no story uses it.</p>
                    )}
                  </details>
                </Card>
              </li>
            );
          })}
        </ul>
      ) : (
        <Card>
          <Empty>{q ? `No pictures match “${q}”.` : "No pictures yet. Upload some above."}</Empty>
        </Card>
      )}
      {pictures.length === 200 ? <p className="mt-3 text-xs text-neutral-500">Showing the 200 newest. Use Find to narrow down.</p> : null}
    </>
  );
}
