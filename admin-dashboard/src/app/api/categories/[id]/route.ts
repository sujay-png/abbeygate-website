import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { usedByWebsite } from "@/lib/collections";
import { wcFetch } from "@/lib/woocommerce";

type Context = { params: Promise<{ id: string }> };
type WcCategory = { id: number; slug: string; parent: number };

const find = (id: number) => wcFetch<WcCategory>(`/products/categories/${id}`, { params: { _fields: "id,slug,parent" } });

/**
 * Changes the name, and where it sits for categories the website does not rely on.
 * The storefront's pages rely on category IDs and slugs, so neither ever changes here.
 */
export async function PUT(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const { name, parentId } = (await req.json()) as { name?: string; parentId?: number };
    if (!name?.trim()) throw new UserError("Enter a name.");
    if (parentId !== undefined && usedByWebsite(await find(id))) {
      throw new UserError("The website relies on this category, so it cannot be moved.");
    }
    await wcFetch(`/products/categories/${id}`, {
      method: "PUT",
      body: { name: name.trim(), ...(parentId !== undefined && { parent: Number(parentId) || 0 }) },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The category could not be saved.");
  }
}

/** Deletes a category. Its products stay on the website. */
export async function DELETE(_req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const [category, inside] = await Promise.all([
      find(id),
      wcFetch<unknown[]>("/products/categories", { params: { parent: id, per_page: 1, _fields: "id,parent" } }),
    ]);
    if (usedByWebsite(category)) {
      throw new UserError("The website relies on this category, so it cannot be deleted.");
    }
    if (inside.length > 0) throw new UserError("Delete or move the categories inside it first.");
    await wcFetch(`/products/categories/${id}`, { method: "DELETE", params: { force: true } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The category could not be deleted.");
  }
}
