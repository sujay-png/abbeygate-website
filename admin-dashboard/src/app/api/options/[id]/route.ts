import { NextResponse } from "next/server";
import { UserError, errorResponse } from "@/lib/api-error";
import { wcFetch } from "@/lib/woocommerce";

/** Adds a choice, such as a new colour, to a product option. */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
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
