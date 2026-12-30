import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { wcFetch } from "@/lib/woocommerce";

export async function POST(req: Request) {
  try {
    const { name, parentId } = (await req.json()) as { name?: string; parentId?: number };
    if (!name?.trim()) throw new UserError("Enter a name.");
    const c = await wcFetch<{ id: number; slug: string }>("/products/categories", {
      method: "POST",
      body: { name: name.trim(), ...(parentId ? { parent: Number(parentId) } : {}) },
    });
    return NextResponse.json({ id: c.id, slug: c.slug }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "The category could not be added.");
  }
}
