import { NextResponse } from "next/server";
import { wpFetch } from "@/lib/wp-rest";

const ALLOWED: Record<string, string> = {
  categories: "/categories",
  tags: "/tags",
};

export async function PUT(
  req: Request,
  context: { params: Promise<{ kind: string; id: string }> },
) {
  try {
    const { kind, id } = await context.params;
    const endpoint = ALLOWED[kind];
    if (!endpoint) {
      return NextResponse.json({ error: "Invalid post taxonomy" }, { status: 400 });
    }
    const body = (await req.json()) as {
      name?: string;
      slug?: string;
      description?: string;
    };
    const updated = await wpFetch(`${endpoint}/${id}`, {
      method: "PUT",
      body: {
        name: body.name?.trim(),
        slug: body.slug?.trim() || undefined,
        description: body.description?.trim(),
      },
    });
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update term" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ kind: string; id: string }> },
) {
  try {
    const { kind, id } = await context.params;
    const endpoint = ALLOWED[kind];
    if (!endpoint) {
      return NextResponse.json({ error: "Invalid post taxonomy" }, { status: 400 });
    }
    const deleted = await wpFetch(`${endpoint}/${id}`, {
      method: "DELETE",
      params: { force: true },
    });
    return NextResponse.json(deleted);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete term" },
      { status: 500 },
    );
  }
}
