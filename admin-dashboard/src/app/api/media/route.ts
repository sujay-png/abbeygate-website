import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { wpFetch } from "@/lib/wp-rest";

/** Hosts commonly cap request bodies at 4.5 MB. */
const MAX_BYTES = 4 * 1024 * 1024;

/** Goes by the file's own bytes, not the type the browser claims. */
function imageType(bytes: Uint8Array): { type: string; ext: string } | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (bytes[0] === 0x89 && ascii(1, 4) === "PNG") return { type: "image/png", ext: "png" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { type: "image/webp", ext: "webp" };
  return null;
}

export async function POST(req: Request) {
  try {
    const bytes = await req.arrayBuffer();
    if (bytes.byteLength > MAX_BYTES) throw new UserError("That photo is over 4 MB. Choose a smaller one.");
    const kind = imageType(new Uint8Array(bytes));
    if (!kind) throw new UserError("Choose a JPG, PNG or WebP photo.");

    const wanted = new URL(req.url).searchParams.get("name") || "";
    const name = wanted.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "photo";
    const media = await wpFetch<{ id: number; source_url: string }>("/media", {
      method: "POST",
      file: { bytes, type: kind.type, name: `${name}.${kind.ext}` },
    });
    return NextResponse.json({ id: media.id, url: media.source_url }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "The photo could not be uploaded.");
  }
}
