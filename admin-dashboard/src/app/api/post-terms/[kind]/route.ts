import { NextResponse } from "next/server";
import { wpFetch } from "@/lib/wp-rest";

const ALLOWED: Record<string, string> = {
  categories: "/categories",
  tags: "/tags",
};

export async function POST(
  req: Request,
  context: { params: Promise<{ kind: string }> },
) {
  try {
    const { kind } = await context.params;
    const endpoint = ALLOWED[kind];
    if (!endpoint) {
      return NextResponse.json({ error: "Invalid post taxonomy" }, { status: 400 });
    }
    const body = (await req.json()) as {
      name: string;
      slug?: string;
      description?: string;
    };
    const created = await wpFetch(endpoint, {
      method: "POST",
      body: {
        name: body.name.trim(),
        slug: body.slug?.trim() || undefined,
        description: body.description?.trim() || undefined,
      },
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create term" },
      { status: 500 },
    );
  }
}
