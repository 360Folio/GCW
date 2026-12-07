import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Kicker, LinesSkeleton } from "@/components/story-list";
import { StoryMarkdown } from "@/components/story-markdown";
import type { Locale } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { formatDate, readingMinutes } from "@/lib/format";
import { SHARE_IMAGE } from "@/lib/brand";
import { getStory } from "@/lib/public-data";
import { isUploaded, smallVersion } from "@/lib/media-url";

type Props = PageProps<"/[locale]/stories/[slug]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  await connection();
  const locale = (await getLocale()) as Locale;
  const story = await getStory(locale, slug);
  if (!story) return {};
  const languages: Record<string, string> = { [locale]: `/${locale}/stories/${slug}` };
  if (story.otherLocale) languages[story.otherLocale] = `/${story.otherLocale}/stories/${slug}`;
  const description = story.seoDescription ?? story.summary ?? undefined;
  return {
    title: story.seoTitle ?? story.title,
    description,
    alternates: { canonical: `/${locale}/stories/${slug}`, languages },
    openGraph: {
      type: "article",
      title: story.title,
      description,
      publishedTime: story.publishedAt,
      authors: story.author ? [story.author] : undefined,
      // A story's own picture is shared when it has one (the large size is 2,000 pixels wide).
      images: [isUploaded(story.image) ? { url: story.image, alt: story.imageAlt ?? story.title } : SHARE_IMAGE],
    },
  };
}

export default function StoryRoute({ params }: Props) {
  return (
    <main id="main" className="mx-auto w-full max-w-[1180px] px-4">
      <Suspense fallback={<div className="py-8"><LinesSkeleton rows={6} /></div>}>
        <Article params={params} />
      </Suspense>
    </main>
  );
}

async function Article({ params }: Pick<Props, "params">) {
  const { slug } = await params;
  await connection();
  const locale = (await getLocale()) as Locale;
  const story = await getStory(locale, slug);
  if (!story) notFound();

  const t = await getTranslations("Story");
  const format = await getFormatter();
  const other = story.otherLocale;
  const updated = new Date(story.updatedAt).getTime() - new Date(story.publishedAt).getTime() > 3_600_000;

  return (
    <article className="grid gap-x-10 py-8 lg:grid-cols-[1fr_300px]">
      <header className="lg:col-span-2">
        <Kicker story={story} />
        <h1 className="mt-2 max-w-[22ch] text-[clamp(2rem,4.6vw,3.2rem)] leading-[1.06] font-bold">{story.title}</h1>
        {story.summary && <p className="mt-4 max-w-[60ch] text-[1.3rem] leading-snug text-ink-2">{story.summary}</p>}
        {story.author && (
          <p className="mt-5 text-[1.05rem]">
            <b>{t("by", { name: story.author })}</b>
            {story.authorBio && <span className="text-muted italic">, {story.authorBio}</span>}
          </p>
        )}
        <p className="meta mt-4 flex flex-wrap gap-x-2 border-b border-rule pb-4">
          <span>
            {story.author ? <b className="text-ink">{t("reviewed")}</b> : <><b className="text-ink">{t("desk")}</b> · {t("reviewed")}</>}
          </span>
          <span aria-hidden>·</span>
          <time dateTime={story.publishedAt}>{formatDate(format, story.publishedAt)}</time>
          {updated && (
            <>
              <span aria-hidden>·</span>
              <span>{t("updated", { date: formatDate(format, story.updatedAt) })}</span>
            </>
          )}
          <span aria-hidden>·</span>
          <span>{t("minRead", { count: readingMinutes(story.body) })}</span>
          {other && (
            <>
              <span aria-hidden>·</span>
              <Link href={`/stories/${story.slug}`} locale={other} lang={other} className="!text-red">
                {t("readOther")}
              </Link>
            </>
          )}
        </p>
      </header>

      <div className="min-w-0">
        {story.image && isUploaded(story.image) && (
          <figure className={`mt-6 ${story.kind === "infographic" ? "" : "max-w-[68ch]"}`}>
            <a href={story.image} target="_blank" rel="noopener" className="block" title={t("openFull")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={story.image}
                srcSet={`${smallVersion(story.image)} 640w, ${story.image} 2000w`}
                sizes="(min-width: 1024px) 760px, 100vw"
                alt={story.imageAlt ?? ""}
                className="w-full border border-rule bg-paper-2"
              />
            </a>
            {(story.imageCredit || story.kind === "infographic") && (
              <figcaption className="meta mt-2 flex flex-wrap justify-between gap-x-4">
                {story.imageCredit && <span>{t("credit", { credit: story.imageCredit })}</span>}
                {story.kind === "infographic" && (
                  <a href={story.image} target="_blank" rel="noopener" className="!text-red">
                    {t("openFull")}
                  </a>
                )}
              </figcaption>
            )}
          </figure>
        )}
        <div className="story-body mt-6">
          <StoryMarkdown sourceCount={story.sources.length} pictures={story.pictures}>
            {story.body}
          </StoryMarkdown>
        </div>
        {story.kind === "opinion" && <p className="mt-8 max-w-[68ch] border-t border-rule pt-3 text-[0.95rem] text-muted italic">{t("opinionNote")}</p>}

        {/* Numbered like references in a paper; [1] in the text links here. */}
        <section aria-labelledby="sources-title" className="mt-10 max-w-[68ch] border-t-[3px] border-ink pt-3">
          <h2 id="sources-title" className="section-label !border-b-0 !pb-0">
            {t("sources")}
          </h2>
          {story.sources.length ? (
            <ol className="text-[0.95rem]">
              {story.sources.map((s, i) => (
                <li key={s.url} id={`source-${i + 1}`} className="source-ref flex scroll-mt-6 gap-3 border-b border-dotted border-rule py-2.5">
                  <span className="meta shrink-0 pt-[0.15em] font-semibold text-ink">[{i + 1}]</span>
                  <span className="min-w-0" lang="en" dir="ltr">
                    <b className="font-semibold">{s.publisher ?? new URL(s.url).hostname}</b>
                    {s.title && <span className="italic">. “{s.title}”</span>}
                    {". "}
                    <a href={s.url} rel="nofollow noopener noreferrer" target="_blank" className="break-all text-muted hover:text-red">
                      {s.url.replace(/^https?:\/\/(www\.)?/, "")}
                    </a>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-muted italic">{t("noSources")}</p>
          )}
        </section>
      </div>

      <aside className="mt-10 self-start border-t-[3px] border-ink pt-3 lg:sticky lg:top-6 lg:mt-6" aria-label={t("checkedTitle")}>
        <h2 className="section-label !border-b-0 !pb-0">{t("checkedTitle")}</h2>
        <p className="text-[0.98rem] text-ink-2">
          {story.kind === "opinion"
            ? t("opinionChecked")
            : story.checkedClaims > 0
              ? t("checkedBody", { count: story.checkedClaims })
              : t("checkedNone")}
        </p>
        <p className="meta mt-5">
          {t.rich("correction", {
            link: (chunks) => (
              <Link href="/about#corrections" className="underline">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </aside>
    </article>
  );
}
