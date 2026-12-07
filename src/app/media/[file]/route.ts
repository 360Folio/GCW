import { connection } from "next/server";
import { readMedia } from "@/lib/media";

// Uploaded pictures (see src/lib/media.ts). File names come from the picture's
// own content, so a name never changes meaning and can be cached for a year.
export async function GET(_request: Request, { params }: RouteContext<"/media/[file]">) {
  await connection();
  const { file } = await params;
  const data = await readMedia(file);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(data.length),
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
