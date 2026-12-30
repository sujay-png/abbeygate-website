import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { mapPost, type RawWpPost } from "@/lib/mappers";
import { POST_PARAMS, postPayload, type PostInput } from "@/lib/post-payload";
import { wpFetch } from "@/lib/wp-rest";

type Context = { params: Promise<{ id: string }> };

export async function PUT(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const input = (await req.json()) as PostInput;
    if (input.title !== undefined && !input.title.trim()) throw new UserError("Enter a title.");
    await wpFetch(`/posts/${id}`, { method: "PUT", body: postPayload(input) });
    return NextResponse.json(mapPost(await wpFetch<RawWpPost>(`/posts/${id}`, { params: POST_PARAMS })));
  } catch (err) {
    return errorResponse(err, "The post could not be saved.");
  }
}

/** Moves the post to the WordPress bin, where it can still be restored. */
export async function DELETE(_req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    await wpFetch(`/posts/${id}`, { method: "DELETE" });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The post could not be deleted.");
  }
}
