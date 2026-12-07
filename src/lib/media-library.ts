import "server-only";
import { randomUUID } from "node:crypto";
import { desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { media, stories, storyTranslations, type Locale } from "@/db/schema";
import { smallVersion } from "./media-url";
import type { SavedImage } from "./media";

/*
 * The picture library: one row per uploaded picture (src/lib/media.ts saves
 * the files). Uploading the same file twice gives the same picture.
 */

export type LibraryPicture = typeof media.$inferSelect;

/** Adds a saved upload to the library, or returns the existing row for the same file. */
export async function addToLibrary(saved: SavedImage, { credit, uploadedBy }: { credit?: string | null; uploadedBy: string }): Promise<LibraryPicture> {
  const db = getDb();
  const [existing] = await db.select().from(media).where(eq(media.url, saved.url)).limit(1);
  if (existing) {
    if (credit && !existing.credit) await db.update(media).set({ credit }).where(eq(media.id, existing.id));
    return { ...existing, credit: existing.credit ?? credit ?? null };
  }
  const now = new Date();
  const row = {
    id: randomUUID(),
    url: saved.url,
    width: saved.width,
    height: saved.height,
    bytes: saved.bytes,
    credit: credit ?? null,
    altEn: null,
    altUr: null,
    captionEn: null,
    captionUr: null,
    uploadedBy,
    createdAt: now,
    updatedAt: now,
  };
  await db.insert(media).values(row);
  return row;
}

/** What the picture picker in the editor needs. */
export type PickerPicture = { id: string; url: string; thumb: string; alt: string | null; credit: string | null };

export const toPicker = (p: LibraryPicture): PickerPicture => ({ id: p.id, url: p.url, thumb: smallVersion(p.url), alt: p.altEn, credit: p.credit });

export async function listLibrary(query = "", limit = 200): Promise<LibraryPicture[]> {
  const q = query.trim();
  const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return getDb()
    .select()
    .from(media)
    .where(q ? or(like(media.altEn, pattern), like(media.altUr, pattern), like(media.captionEn, pattern), like(media.credit, pattern)) : undefined)
    .orderBy(desc(media.createdAt))
    .limit(limit);
}

/** The 24-character name shared by both sizes of a picture. */
const fileId = (url: string) => url.slice("/media/".length, "/media/".length + 24);

/** How many stories use each picture, as main picture or inside their text. */
export async function usageCounts(urls: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!urls.length) return out;
  const db = getDb();
  const [main, inText] = await Promise.all([
    db
      .select({ url: stories.featuredImageUrl, n: sql<number>`count(*)`.mapWith(Number) })
      .from(stories)
      .where(inArray(stories.featuredImageUrl, urls))
      .groupBy(stories.featuredImageUrl),
    db
      .select({ storyId: storyTranslations.storyId, body: storyTranslations.body })
      .from(storyTranslations)
      .where(or(...urls.map((u) => like(storyTranslations.body, `%${fileId(u)}%`)))),
  ]);
  for (const r of main) if (r.url) out.set(r.url, (out.get(r.url) ?? 0) + r.n);
  for (const u of urls) {
    const ids = new Set(inText.filter((r) => r.body.includes(fileId(u))).map((r) => r.storyId));
    if (ids.size) out.set(u, (out.get(u) ?? 0) + ids.size);
  }
  return out;
}

/** Library pictures shown in a text, by address, with the words for one language. */
export type PictureInfo = { url: string; width: number | null; height: number | null; alt: string | null; caption: string | null; credit: string | null };

export const PICTURE_IN_TEXT = /!\[[^\]]*\]\((\/media\/[a-f0-9]{24}-large\.webp)\)/g;

export async function picturesIn(bodies: string[], locale: Locale): Promise<Record<string, PictureInfo>> {
  const urls = [...new Set(bodies.flatMap((b) => [...b.matchAll(PICTURE_IN_TEXT)].map((m) => m[1])))];
  if (!urls.length) return {};
  const rows = await getDb().select().from(media).where(inArray(media.url, urls));
  return Object.fromEntries(
    rows.map((r) => [
      r.url,
      {
        url: r.url,
        width: r.width,
        height: r.height,
        // Urdu readers get the Urdu words, falling back to English.
        alt: (locale === "ur" && r.altUr) || r.altEn,
        caption: (locale === "ur" && r.captionUr) || r.captionEn,
        credit: r.credit,
      },
    ]),
  );
}
