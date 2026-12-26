import { NextResponse } from "next/server";
import { wcFetch } from "@/lib/woocommerce";

const ALLOWED: Record<string, string> = {
  categories: "/products/categories",
  brands: "/products/brands",
  attributes: "/products/attributes",
  tags: "/products/tags",
};

export async function POST(
  req: Request,
  context: { params: Promise<{ kind: string }> },
) {
  try {
    const { kind } = await context.params;
    const endpoint = ALLOWED[kind];
    if (!endpoint) {
      return NextResponse.json({ error: "Invalid taxonomy kind" }, { status: 400 });
    }
    const body = (await req.json()) as {
      name: string;
      slug?: string;
      parentId?: number;
      terms?: string[];
    };

    const payload: Record<string, unknown> = {
      name: body.name.trim(),
      slug: body.slug?.trim() || undefined,
    };
    if (kind === "categories" && body.parentId) {
      payload.parent = body.parentId;
    }

    const created = await wcFetch<{ id: number; name: string; slug: string }>(
      endpoint,
      { method: "POST", body: payload },
    );

    if (kind === "attributes" && Array.isArray(body.terms) && body.terms.length > 0) {
      await Promise.allSettled(
        body.terms.map((term) =>
          wcFetch(`/products/attributes/${created.id}/terms`, {
            method: "POST",
            body: { name: term },
          }),
        ),
      );
    }

    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save item" },
      { status: 500 },
    );
  }
}
