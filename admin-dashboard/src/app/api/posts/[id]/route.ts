import { NextResponse } from "next/server";
import { wpFetch } from "@/lib/wp-rest";

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = (await req.json()) as {
      title?: string;
      slug?: string;
      excerpt?: string;
      content?: string;
      status?: string;
      categoryIds?: number[];
      tagIds?: number[];
    };

    const payload: Record<string, unknown> = {};
    if (body.title !== undefined) payload.title = body.title.trim();
    if (body.slug !== undefined) payload.slug = body.slug.trim();
    if (body.excerpt !== undefined) payload.excerpt = body.excerpt;
    if (body.content !== undefined) payload.content = body.content;
    if (body.status !== undefined) payload.status = body.status;
    if (Array.isArray(body.categoryIds)) payload.categories = body.categoryIds;
    if (Array.isArray(body.tagIds)) payload.tags = body.tagIds;

    const updated = await wpFetch(`/posts/${id}`, {
      method: "PUT",
      body: payload,
    });
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update post" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const url = new URL(req.url);
    const force = url.searchParams.get("force") === "true";
    const deleted = await wpFetch(`/posts/${id}`, {
      method: "DELETE",
      params: { force },
    });
    return NextResponse.json(deleted);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete post" },
      { status: 500 },
    );
  }
}
