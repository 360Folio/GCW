import { Field, input } from "./ui";

type Options = { conflicts: { id: string; label: string }[]; topics: { id: string; label: string }[] };

export function TaxonomySelects({
  options,
  conflictId,
  topicId,
}: {
  options: Options;
  conflictId?: string | null;
  topicId?: string | null;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Conflict">
        <select name="conflictId" defaultValue={conflictId ?? ""} className={input}>
          <option value="">None</option>
          {options.conflicts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Section">
        <select name="topicId" defaultValue={topicId ?? ""} className={input}>
          <option value="">None</option>
          {options.topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

const KINDS = { news: "News", opinion: "Opinion", report: "Report", infographic: "Infographic" } as const;

export function KindSelect({ kind = "news" }: { kind?: keyof typeof KINDS }) {
  return (
    <Field
      label="Type"
      hint="Each type has its own section on the site. News, Reports and Infographics need sources and the claims check; an Opinion needs the writer’s name instead. An Infographic also needs its picture."
    >
      <select name="kind" defaultValue={kind} className={input}>
        {(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => (
          <option key={k} value={k}>
            {KINDS[k]}
          </option>
        ))}
      </select>
    </Field>
  );
}

/** Writer's name and bio, shown for opinion pieces, in the language being edited. */
export function BylineFields({ name, bio, dir }: { name?: string | null; bio?: string | null; dir?: "rtl" | "ltr" }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Writer's name" hint="Opinion pieces only.">
        <input name="authorName" defaultValue={name ?? ""} maxLength={120} dir={dir} className={input} />
      </Field>
      <Field label="Writer's bio" hint="One line, e.g. “a former ambassador to Kabul”.">
        <input name="authorBio" defaultValue={bio ?? ""} maxLength={300} dir={dir} className={input} />
      </Field>
    </div>
  );
}
