import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { wcFetch } from "@/lib/woocommerce";
import { decodeHtml } from "@/lib/wp-rest";

type Context = { params: Promise<{ id: string }> };

async function findTerm(id: number, name: string | undefined) {
  const terms = await wcFetch<Array<{ id: number; name: string }>>(`/products/attributes/${id}/terms`, {
    params: { per_page: 100 },
  });
  const term = terms.find((t) => decodeHtml(t.name) === name);
  if (!term) throw new UserError("This choice is no longer on the website. Refresh the page.");
  return term;
}

/** Adds a choice, such as a new colour, to a product option. */
export async function POST(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const { name } = (await req.json()) as { name?: string };
    if (!name?.trim()) throw new UserError("Enter a name.");
    await wcFetch(`/products/attributes/${id}/terms`, { method: "POST", body: { name: name.trim() } });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return errorResponse(err, "The option could not be added.");
  }
}

/** Renames a choice. Products that use it keep it, under the new name. */
export async function PUT(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const { term, name } = (await req.json()) as { term?: string; name?: string };
    if (!name?.trim()) throw new UserError("Enter a name.");
    const found = await findTerm(id, term);
    await wcFetch(`/products/attributes/${id}/terms/${found.id}`, { method: "PUT", body: { name: name.trim() } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The option could not be renamed.");
  }
}

/** Deletes a choice. When products use it, the person must have agreed to take it off them. */
export async function DELETE(req: Request, context: Context) {
  try {
    const id = Number((await context.params).id);
    const { term, fromProducts } = (await req.json()) as { term?: string; fromProducts?: boolean };
    const [found, group] = await Promise.all([
      findTerm(id, term),
      wcFetch<{ slug: string }>(`/products/attributes/${id}`),
    ]);
    const inUse = (status: string) =>
      wcFetch<unknown[]>("/products", {
        params: { attribute: group.slug, attribute_term: found.id, status, per_page: 1, _fields: "id" },
      });
    if (!fromProducts) {
      const used = await Promise.all([inUse("any"), inUse("trash")]);
      if (used.some((products) => products.length > 0)) {
        throw new UserError("A product uses this choice. Click Refresh, then try again.");
      }
    }
    await wcFetch(`/products/attributes/${id}/terms/${found.id}`, { method: "DELETE", params: { force: true } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, "The option could not be deleted.");
  }
}
