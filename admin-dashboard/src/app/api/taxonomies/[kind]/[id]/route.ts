import { NextResponse } from "next/server";
import { wcFetch } from "@/lib/woocommerce";

const ALLOWED: Record<string, string> = {
  categories: "/products/categories",
  brands: "/products/brands",
  attributes: "/products/attributes",
  tags: "/products/tags",
};

export async function PUT(
  req: Request,
  context: { params: Promise<{ kind: string; id: string }> },
) {
  try {
    const { kind, id } = await context.params;
    const endpoint = ALLOWED[kind];
    if (!endpoint) {
      return NextResponse.json({ error: "Invalid taxonomy kind" }, { status: 400 });
    }
    const body = (await req.json()) as {
      name?: string;
      slug?: string;
      parentId?: number;
    };
    const updated = await wcFetch(`${endpoint}/${id}`, {
      method: "PUT",
      body: {
        name: body.name?.trim(),
        slug: body.slug?.trim() || undefined,
        parent: kind === "categories" && body.parentId !== undefined ? body.parentId : undefined,
      },
    });
    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update item" },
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
      return NextResponse.json({ error: "Invalid taxonomy kind" }, { status: 400 });
    }
    const deleted = await wcFetch(`${endpoint}/${id}`, {
      method: "DELETE",
      params: { force: true },
    });
    return NextResponse.json(deleted);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete item" },
      { status: 500 },
    );
  }
}
