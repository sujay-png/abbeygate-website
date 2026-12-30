import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { mapPost, type RawWpPost } from "@/lib/mappers";
import { POST_PARAMS, postPayload, type PostInput } from "@/lib/post-payload";
import { wpFetch } from "@/lib/wp-rest";

export async function POST(req: Request) {
  try {
    const input = (await req.json()) as PostInput;
    if (!input.title?.trim()) throw new UserError("Enter a title.");
    const { id } = await wpFetch<{ id: number }>("/posts", {
      method: "POST",
      body: { status: "draft", ...postPayload(input) },
    });
    return NextResponse.json(mapPost(await wpFetch<RawWpPost>(`/posts/${id}`, { params: POST_PARAMS })), {
      status: 201,
    });
  } catch (err) {
    return errorResponse(err, "The post could not be added.");
  }
}
