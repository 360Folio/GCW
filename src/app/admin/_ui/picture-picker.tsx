"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { chooseStoryImage } from "@/app/admin/actions/stories";
import type { PickerPicture } from "@/lib/media-library";
import { PictureUploader } from "./picture-uploader";
import { btn, input } from "./ui";

/**
 * Opens the picture library. In "insert" mode the chosen picture goes into
 * the story text at the cursor as ![](/media/…); in "main" mode it becomes
 * the story's main picture. A new upload can be used straight away.
 */
export function PicturePicker({
  pictures,
  mode,
  textareaId,
  storyId,
  label,
}: {
  pictures: PickerPicture[];
  mode: "insert" | "main";
  textareaId?: string;
  storyId?: string;
  label?: string;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState(pictures);
  const [q, setQ] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();
  // The window is created when opened and placed at the end of the page, not
  // inside the editor's form: it holds its own upload form, and a form can't
  // sit inside another form.
  const [open, setOpen] = useState(false);

  const shown = list.filter(
    (p) =>
      !q.trim() ||
      `${p.alt ?? ""} ${p.credit ?? ""}`
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );

  function use(p: PickerPicture) {
    if (mode === "insert") {
      const area = textareaId
        ? (document.getElementById(textareaId) as HTMLTextAreaElement | null)
        : null;
      if (!area) return;
      const at = area.selectionStart ?? area.value.length;
      const before = area.value.slice(0, at).replace(/\s*$/, "");
      const after = area.value.slice(at).replace(/^\s*/, "");
      const marker = `![](${p.url})`;
      area.value = `${before}${before ? "\n\n" : ""}${marker}${after ? "\n\n" : ""}${after}`;
      const caret = before.length + (before ? 2 : 0) + marker.length;
      dialog.current?.close();
      area.focus();
      area.setSelectionRange(caret, caret);
      return;
    }
    if (!storyId) return;
    startTransition(async () => {
      const r = await chooseStoryImage(storyId, p.url);
      setMessage({ ok: r.ok, text: r.message });
      if (r.ok) {
        dialog.current?.close();
        router.refresh();
      }
    });
  }

  return (
    <>
      <button
        type="button"
        className={btn}
        onClick={() => setOpen(true)}
      >
        {label ??
          (mode === "insert" ? "Insert picture" : "Choose from library")}
      </button>
      {message && !message.ok ? (
        <p className="text-sm text-red-700">{message.text}</p>
      ) : null}
      {open &&
        createPortal(
          <dialog
            ref={(el) => {
              dialog.current = el;
              if (el && !el.open) el.showModal();
            }}
            onClose={() => setOpen(false)}
            aria-label="Picture library"
            className="m-auto w-[min(100%-2rem,56rem)] rounded-lg border border-neutral-200 p-0 shadow-xl backdrop:bg-black/40"
          >
            <div className="flex max-h-[85vh] flex-col">
              <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-5 py-3">
                <h2 className="font-semibold">
                  {mode === "insert"
                    ? "Insert a picture"
                    : "Choose the main picture"}
                </h2>
                <button
                  type="button"
                  className={btn}
                  onClick={() => dialog.current?.close()}
                >
                  Close
                </button>
              </div>
              <div className="overflow-y-auto px-5 py-4">
                <details className="mb-4 rounded-md border border-neutral-200 p-3">
                  <summary className="cursor-pointer text-sm font-medium select-none">
                    Upload a new picture
                  </summary>
                  <div className="mt-3">
                    <PictureUploader
                      multiple={false}
                      compact
                      onUploaded={(p) => {
                        setList((l) => [p, ...l.filter((x) => x.id !== p.id)]);
                        use(p);
                      }}
                    />
                    <p className="mt-2 text-xs text-neutral-500">
                      It goes into the library too. Describe it on the Pictures
                      page.
                    </p>
                  </div>
                </details>
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Find by description or credit"
                  aria-label="Find a picture"
                  className={`${input} !mt-0 mb-4`}
                />
                {shown.length ? (
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {shown.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => use(p)}
                          className="group block w-full rounded-md border border-neutral-200 p-1.5 text-start hover:border-neutral-900 focus-visible:border-neutral-900 disabled:opacity-50"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={p.thumb}
                            alt=""
                            loading="lazy"
                            className="aspect-[4/3] w-full rounded bg-neutral-50 object-cover"
                          />
                          <span className="mt-1.5 line-clamp-2 block text-xs text-neutral-700">
                            {p.alt || (
                              <span className="text-amber-700">
                                Not described yet
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-6 text-center text-sm text-neutral-500">
                    {list.length
                      ? "No pictures match."
                      : "The library is empty. Upload a picture above."}
                  </p>
                )}
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
