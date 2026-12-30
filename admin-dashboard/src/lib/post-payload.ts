export type PostInput = {
  title?: string;
  excerpt?: string;
  content?: string;
  status?: "publish" | "draft";
  photoId?: number | null;
};

/** Holds only what was sent, so an unedited article body is never rewritten. */
export function postPayload(input: PostInput): Record<string, unknown> {
  return {
    ...(input.title !== undefined && { title: input.title.trim() }),
    ...(input.excerpt !== undefined && { excerpt: input.excerpt.trim() }),
    ...(input.content !== undefined && { content: input.content }),
    ...(input.status !== undefined && { status: input.status === "publish" ? "publish" : "draft" }),
    ...(input.photoId !== undefined && { featured_media: input.photoId ?? 0 }),
  };
}

export const POST_PARAMS = { _embed: "wp:featuredmedia", context: "edit" };
