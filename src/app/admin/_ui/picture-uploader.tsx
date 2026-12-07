"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { uploadPicture } from "@/app/admin/actions/pictures";
import type { PickerPicture } from "@/lib/media-library";
import { btnPrimary, input } from "./ui";

const MAX = 10 * 1024 * 1024;

/**
 * Uploads one or more pictures to the library, one request per file so each
 * stays under the size limit. Calls `onUploaded` with each new picture.
 */
export function PictureUploader({ onUploaded, multiple = true, compact = false }: { onUploaded?: (p: PickerPicture) => void; multiple?: boolean; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ ok: boolean; text: string }[]>([]);

  async function upload(form: HTMLFormElement) {
    const files = [...((form.elements.namedItem("files") as HTMLInputElement).files ?? [])];
    const credit = (form.elements.namedItem("credit") as HTMLInputElement).value;
    if (!files.length) return setLines([{ ok: false, text: "Choose one or more pictures first." }]);
    setBusy(true);
    setLines([]);
    for (const [i, file] of files.entries()) {
      setLines((l) => [...l, { ok: true, text: `Uploading ${i + 1} of ${files.length}: ${file.name}…` }]);
      let line: { ok: boolean; text: string };
      if (file.size > MAX) {
        line = { ok: false, text: `“${file.name}” is too big (10 MB at most).` };
      } else {
        const fd = new FormData();
        fd.set("image", file);
        fd.set("credit", credit);
        try {
          const r = await uploadPicture(fd);
          line = { ok: r.ok, text: r.message };
          if (r.ok && r.picture) onUploaded?.(r.picture);
        } catch {
          line = { ok: false, text: `“${file.name}” couldn’t be uploaded. Try again.` };
        }
      }
      setLines((l) => [...l.slice(0, -1), line]);
    }
    setBusy(false);
    form.reset();
    router.refresh();
  }

  return (
    <form
      aria-busy={busy}
      onSubmit={(e) => {
        e.preventDefault();
        void upload(e.currentTarget);
      }}
      className={compact ? "space-y-2" : "flex flex-wrap items-end gap-3"}
    >
      <fieldset disabled={busy} className="contents">
        <label className={`block text-sm font-medium ${compact ? "" : "min-w-[min(100%,18rem)] flex-1"}`}>
          {multiple ? "Pictures (JPG, PNG or WebP, up to 10 MB each)" : "Picture (JPG, PNG or WebP, up to 10 MB)"}
          <input
            type="file"
            name="files"
            multiple={multiple}
            accept="image/jpeg,image/png,image/webp"
            className={`${input} file:me-3 file:rounded file:border-0 file:bg-neutral-100 file:px-3 file:py-1`}
          />
        </label>
        <label className={`block text-sm font-medium ${compact ? "" : "min-w-[min(100%,14rem)] flex-1"}`}>
          Credit <span className="font-normal text-neutral-500">(optional, for all of them)</span>
          <input name="credit" maxLength={255} placeholder="Photo: UNHCR" className={input} />
        </label>
        <button className={`${btnPrimary} ${compact ? "" : "mb-0.5"}`}>{busy ? "Uploading…" : "Upload"}</button>
      </fieldset>
      {lines.length ? (
        <ul role="status" aria-live="polite" className="w-full space-y-0.5 text-sm">
          {lines.map((l, i) => (
            <li key={i} className={l.ok ? "text-green-700" : "text-red-700"}>
              {l.text}
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
