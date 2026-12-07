import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getLocale, getNow, getTranslations } from "next-intl/server";
import type { Locale, StoryKind } from "@/db/schema";
import { getSection } from "@/lib/public-data";
import { LinesSkeleton, PictureGrid, StoryRows } from "./story-list";

/* The Opinion, Reports and Infographics pages: one type of piece, newest first. */

export type SectionKey = "opinion" | "reports" | "infographics";
const KIND: Record<SectionKey, StoryKind> = { opinion: "opinion", reports: "report", infographics: "infographic" };

export async function sectionMetadata(section: SectionKey): Promise<Metadata> {
  const t = await getTranslations("Section");
  const locale = await getLocale();
  return {
    title: t(`${section}.title`),
    description: t(`${section}.intro`),
    alternates: { canonical: `/${locale}/${section}`, languages: { en: `/en/${section}`, ur: `/ur/${section}` } },
  };
}

export function SectionPage({ section }: { section: SectionKey }) {
  return (
    <main id="main" className="mx-auto w-full max-w-[1180px] px-4">
      <Header section={section} />
      <Suspense fallback={<div className="py-4"><LinesSkeleton rows={5} /></div>}>
        <List section={section} />
      </Suspense>
    </main>
  );
}

async function Header({ section }: { section: SectionKey }) {
  const t = await getTranslations("Section");
  return (
    <header className="rule-double py-8">
      <h1 className="text-[clamp(2.2rem,5vw,3.4rem)] leading-tight font-bold">{t(`${section}.title`)}</h1>
      <p className="mt-2 max-w-[60ch] text-[1.1rem] text-muted italic">{t(`${section}.intro`)}</p>
    </header>
  );
}

async function List({ section }: { section: SectionKey }) {
  await connection();
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations("Section");
  const stories = await getSection(locale, KIND[section]);
  const now = (await getNow()).getTime();
  if (!stories.length) return <p className="py-10 text-muted italic">{t(`${section}.empty`)}</p>;
  return section === "infographics" ? <PictureGrid stories={stories} now={now} /> : <StoryRows stories={stories} now={now} showKind={false} />;
}
