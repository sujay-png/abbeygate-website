import { NextResponse } from "next/server";
import { hasWpAppAuth, wpFetch } from "@/lib/wp-rest";

export async function POST(req: Request) {
  try {
    if (!hasWpAppAuth()) {
      return NextResponse.json(
        {
          error:
            "Add WP_USERNAME and WP_APP_PASSWORD to admin-dashboard/.env.local to create posts in WordPress.",
        },
        { status: 400 },
      );
    }

    const body = (await req.json()) as {
      title: string;
      slug?: string;
      excerpt?: string;
      content?: string;
      status?: string;
      categoryIds?: number[];
      tagIds?: number[];
    };

    const created = await wpFetch<{ id: number }>("/posts", {
      method: "POST",
      body: {
        title: body.title.trim(),
        slug: body.slug?.trim() || undefined,
        excerpt: body.excerpt || "",
        content: body.content || "",
        status: body.status === "publish" ? "publish" : "draft",
        categories: body.categoryIds?.length ? body.categoryIds : undefined,
        tags: body.tagIds?.length ? body.tagIds : undefined,
      },
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create post" },
      { status: 500 },
    );
  }
}
