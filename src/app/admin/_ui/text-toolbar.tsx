"use client";

import type { PickerPicture } from "@/lib/media-library";
import { formatLines, wrapSelection, type Edit, type LineKind } from "@/lib/markdown-tools";
import { PicturePicker } from "./picture-picker";

/*
 * Formatting buttons above a story's text box. They add the Markdown marks
 * for the writer, at the cursor or around the selected text: lists and
 * quotes work on whole lines, and pressing a list button again removes it.
 */

type Area = HTMLTextAreaElement;

function apply(area: Area, { value, start, end }: Edit) {
  area.value = value;
  area.focus();
  area.setSelectionRange(start, end);
  area.dispatchEvent(new Event("input", { bubbles: true }));
}

const wrap = (a: Area, before: string, after: string, placeholder: string) =>
  apply(a, wrapSelection(a.value, a.selectionStart, a.selectionEnd, before, after, placeholder));
const lines = (a: Area, kind: LineKind) => apply(a, formatLines(a.value, a.selectionStart, a.selectionEnd, kind));

export function TextToolbar({ textareaId, pictures }: { textareaId: string; pictures: PickerPicture[] }) {
  const run = (fn: (a: Area) => void) => () => {
    const area = document.getElementById(textareaId) as Area | null;
    if (area) fn(area);
  };
  const tools: { label: string; title: string; onClick: () => void; className?: string }[] = [
    { label: "• List", title: "Bulleted list: one item per line", onClick: run((a) => lines(a, "bullet")) },
    { label: "1. List", title: "Numbered list: one item per line", onClick: run((a) => lines(a, "number")) },
    { label: "B", title: "Bold", onClick: run((a) => wrap(a, "**", "**", "bold text")), className: "font-bold" },
    { label: "I", title: "Italic", onClick: run((a) => wrap(a, "_", "_", "italic text")), className: "italic font-serif" },
    { label: "Subheading", title: "Subheading", onClick: run((a) => lines(a, "heading")) },
    { label: "Quote", title: "Quotation", onClick: run((a) => lines(a, "quote")) },
    { label: "Link", title: "Link: select the words, then add the address", onClick: run((a) => wrap(a, "[", "](https://)", "link text")) },
  ];
  return (
    <div role="toolbar" aria-label="Formatting" aria-controls={textareaId} className="flex flex-wrap items-center gap-1.5">
      {tools.map((t) => (
        <button
          key={t.label}
          type="button"
          title={t.title}
          aria-label={t.title}
          onMouseDown={(e) => e.preventDefault()} // keep the text box's selection
          onClick={t.onClick}
          className={`rounded border border-neutral-300 bg-white px-2.5 py-1 text-sm hover:bg-neutral-100 ${t.className ?? ""}`}
        >
          {t.label}
        </button>
      ))}
      <span className="mx-1 h-5 w-px bg-neutral-200" aria-hidden />
      <PicturePicker pictures={pictures} mode="insert" textareaId={textareaId} />
    </div>
  );
}

const HINT =
  "One line per list item. A blank line starts a new paragraph. Pictures go where the cursor is; each shows with its caption and credit in the reader’s language.";

/** "Story text": label, formatting toolbar, the text box and a short hint. */
export function StoryBodyField({
  pictures,
  defaultValue,
  rows = 22,
  required = false,
  dir,
  lang,
  className,
}: {
  pictures: PickerPicture[];
  defaultValue?: string;
  rows?: number;
  required?: boolean;
  dir?: "ltr" | "rtl";
  lang?: string;
  className: string;
}) {
  return (
    <div>
      <label htmlFor="story-body" className="text-sm font-medium text-neutral-800">
        Story text
      </label>
      <div className="mt-1.5">
        <TextToolbar textareaId="story-body" pictures={pictures} />
      </div>
      <textarea id="story-body" name="body" rows={rows} required={required} defaultValue={defaultValue} dir={dir} lang={lang} className={className} />
      <span className="mt-1 block text-xs text-neutral-500">{HINT}</span>
    </div>
  );
}
