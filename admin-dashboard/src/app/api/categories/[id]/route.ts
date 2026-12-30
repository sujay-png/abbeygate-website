import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { wcFetch } from "@/lib/woocommerce";

/** Renames only. The storefront's pages rely on category IDs and slugs, so neither ever changes here. */
export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const id = Number((await context.params).id);
    const { name } = (await req.json()) as { name?: string };
    if (!name?.trim()) throw new UserError("Enter a name.");
    await wcFetch(`/products/categories/${id}`, { method: "PUT", body: { name: name.trim() } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The category could not be renamed.");
  }
}
