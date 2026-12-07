import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { isUploaded } from "./media-url";

export { isUploaded, smallVersion } from "./media-url";

/*
 * Pictures the editor uploads (infographics and story images). Each upload is
 * checked to be a real image, re-encoded as WebP (which also strips hidden
 * data such as GPS location) and saved in two widths: a large one for the
 * story page and a small one for cards. Files live in MEDIA_DIR, outside the
 * app folder, so a redeploy doesn't delete them; /media/<file> serves them.
 */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const LARGE = 2000; // wide enough to read the small print on an infographic
const SMALL = 640;
const FILE_NAME = /^([a-f0-9]{24})-(large|small)\.webp$/;

export class MediaProblem extends Error {}

export function mediaDir(): string {
  // Outside the build: uploads are read at run time, so the build must not trace this folder.
  return path.resolve(/* turbopackIgnore: true */ process.env.MEDIA_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), "data", "media"));
}

export type SavedImage = { url: string; width: number; height: number; bytes: number };

/** Saves an uploaded picture; returns its public address ("/media/…-large.webp") and size. */
export async function saveImage(file: File): Promise<SavedImage> {
  if (!file.size) throw new MediaProblem("Choose a picture to upload.");
  if (file.size > MAX_UPLOAD_BYTES) throw new MediaProblem("The picture is too big (10 MB at most).");
  const input = Buffer.from(await file.arrayBuffer());

  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new MediaProblem("That file isn't a picture the site can read. Use JPG, PNG or WebP.");
  }
  if (!meta.format || !["jpeg", "png", "webp"].includes(meta.format)) {
    throw new MediaProblem("Use a JPG, PNG or WebP picture.");
  }
  if (!meta.width || !meta.height || meta.width < 300) throw new MediaProblem("The picture is too small (at least 300 pixels wide).");
  if (meta.width * meta.height > 60_000_000) throw new MediaProblem("The picture has too many pixels (60 megapixels at most).");

  const id = createHash("sha256").update(input).digest("hex").slice(0, 24);
  const base = sharp(input, { limitInputPixels: 60_000_000 }).rotate(); // apply the camera's rotation, then drop the metadata
  const [{ data: large, info }, small] = await Promise.all([
    base.clone().resize({ width: LARGE, withoutEnlargement: true }).webp({ quality: 86 }).toBuffer({ resolveWithObject: true }),
    base.clone().resize({ width: SMALL, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(),
  ]);
  const dir = mediaDir();
  await mkdir(dir, { recursive: true });
  await Promise.all([writeFile(path.join(dir, `${id}-large.webp`), large), writeFile(path.join(dir, `${id}-small.webp`), small)]);
  return { url: `/media/${id}-large.webp`, width: info.width, height: info.height, bytes: large.length };
}

/** Deletes both sizes of an uploaded picture (ignores addresses that aren't uploads). */
export async function deleteImage(url: string | null | undefined) {
  if (!isUploaded(url)) return;
  const id = url.slice("/media/".length, "/media/".length + 24);
  await Promise.all(["large", "small"].map((s) => unlink(path.join(mediaDir(), `${id}-${s}.webp`)).catch(() => {})));
}

/** Reads one stored file for /media/<name>, or null if the name isn't one of ours. */
export async function readMedia(name: string): Promise<Buffer | null> {
  if (!FILE_NAME.test(name)) return null;
  try {
    return await readFile(path.join(mediaDir(), name));
  } catch {
    return null;
  }
}
