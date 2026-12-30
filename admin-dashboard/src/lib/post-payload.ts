import { SEO_META } from "./product-payload.ts";

export type PostInput = {
  title?: string;
  excerpt?: string;
  content?: string;
  status?: "publish" | "draft";
  photoId?: number | null;
  seoTitle?: string;
  seoDescription?: string;
};

function seoMeta(input: PostInput) {
  const meta: Record<string, string> = {};
  if (input.seoTitle !== undefined) meta[SEO_META.seoTitle] = input.seoTitle.trim();
  if (input.seoDescription !== undefined) meta[SEO_META.seoDescription] = input.seoDescription.trim();
  return Object.keys(meta).length > 0 ? { meta } : {};
}

/** Holds only what was sent, so an unedited article body is never rewritten. */
export function postPayload(input: PostInput): Record<string, unknown> {
  return {
    ...(input.title !== undefined && { title: input.title.trim() }),
    ...(input.excerpt !== undefined && { excerpt: input.excerpt.trim() }),
    ...(input.content !== undefined && { content: input.content }),
    ...(input.status !== undefined && { status: input.status === "publish" ? "publish" : "draft" }),
    ...(input.photoId !== undefined && { featured_media: input.photoId ?? 0 }),
    ...seoMeta(input),
  };
}

export const POST_PARAMS = { _embed: "wp:featuredmedia", context: "edit" };
