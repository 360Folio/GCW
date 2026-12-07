"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/db";
import { media } from "@/db/schema";
import { checked, done, fail, guard, optional, refreshPublic, type ActionResult } from "@/lib/admin-guard";
import { deleteImage, MediaProblem, saveImage } from "@/lib/media";
import { addToLibrary, toPicker, usageCounts, type PickerPicture } from "@/lib/media-library";

/*
 * The picture library. Uploads come one file at a time (the page sends
 * several files one after another), so each request stays under the size limit.
 */

export type UploadResult = ActionResult & { picture?: PickerPicture };

export async function uploadPicture(fd: FormData): Promise<UploadResult> {
  const { session, log } = await guard();
  const file = fd.get("image");
  if (!(file instanceof File) || !file.size) return fail("Choose a picture to upload.");
  const credit = optional(fd, "credit");
  if (credit && credit.length > 255) return fail("The credit is too long (255 characters at most).");
  try {
    const picture = await addToLibrary(await saveImage(file), { credit, uploadedBy: session.user.id });
    await log({ action: "media.upload", entityType: "media", entityId: picture.id, details: { name: file.name.slice(0, 120) } });
    return { ...done(`“${file.name}” added.`), picture: toPicker(picture) };
  } catch (error) {
    if (error instanceof MediaProblem) return fail(`“${file.name}”: ${error.message}`);
    throw error;
  }
}

const limits = { credit: 255, altEn: 1000, altUr: 1000, captionEn: 500, captionUr: 500 } as const;

export async function updatePicture(id: string, fd: FormData): Promise<ActionResult> {
  const { log } = await guard();
  const values = Object.fromEntries(Object.keys(limits).map((k) => [k, optional(fd, k)])) as Record<keyof typeof limits, string | null>;
  for (const [k, max] of Object.entries(limits)) {
    if ((values[k as keyof typeof limits]?.length ?? 0) > max) return fail(`One of the fields is too long (${max} characters at most).`);
  }
  const db = getDb();
  const [picture] = await db.select({ id: media.id }).from(media).where(eq(media.id, id)).limit(1);
  if (!picture) return fail("This picture is no longer in the library.");
  await db.update(media).set(values).where(eq(media.id, id));
  await log({ action: "media.update", entityType: "media", entityId: id });
  refreshPublic({ stories: true }); // stories show the new words
  return done("Saved.");
}

export async function deletePicture(id: string, fd: FormData): Promise<ActionResult> {
  const { log } = await guard();
  if (!checked(fd, "confirm")) return fail("Tick the box to confirm.");
  const db = getDb();
  const [picture] = await db.select().from(media).where(eq(media.id, id)).limit(1);
  if (!picture) return fail("This picture is no longer in the library.");
  const used = (await usageCounts([picture.url])).get(picture.url) ?? 0;
  if (used) return fail(`${used} ${used === 1 ? "story uses" : "stories use"} this picture. Remove it from ${used === 1 ? "that story" : "those stories"} first.`);
  await db.delete(media).where(eq(media.id, id));
  await deleteImage(picture.url);
  await log({ action: "media.delete", entityType: "media", entityId: id, details: { url: picture.url } });
  refresh();
  return done("Deleted.");
}
