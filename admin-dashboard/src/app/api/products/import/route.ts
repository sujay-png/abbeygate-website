import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-error";
import { wcFetch } from "@/lib/woocommerce";
import {
  FIELD_KEYS,
  buildUpdate,
  normaliseSku,
  planImport,
  planProduct,
  type FieldKey,
  type ImportRow,
  type LiveProduct,
} from "@/lib/import/product-import";

export const maxDuration = 60;

/** Products per apply request. Small, because the WordPress host struggles with large batches. */
const MAX_APPLY = 20;
const PRODUCT_FIELDS =
  "id,name,sku,status,regular_price,weight,description,short_description,manage_stock,stock_quantity,low_stock_amount,meta_data";

type ImportRequest =
  | { action: "preview"; rows: ImportRow[]; fields: FieldKey[] }
  | { action: "apply"; items: Array<{ id: number; row: ImportRow }>; fields: FieldKey[] };

type BatchResult = { update?: Array<{ id: number; error?: { message?: string } }> };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Retrying is safe: every import write sets an absolute value, so repeating it changes nothing. */
async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (err) {
      const busy = err instanceof Error && /^WooCommerce (429|502|503|504|508)/.test(err.message);
      if (!busy || attempt === 3) throw err;
      await sleep(attempt * 3000);
    }
  }
}

async function fetchCatalogue(): Promise<LiveProduct[]> {
  const all: LiveProduct[] = [];
  for (let page = 1; ; page += 1) {
    const batch = await withRetry(() =>
      wcFetch<LiveProduct[]>("/products", {
        params: { per_page: 100, page, status: "any", orderby: "id", order: "asc", _fields: PRODUCT_FIELDS },
      }),
    );
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ImportRequest;
    const fields = (Array.isArray(body.fields) ? body.fields : []).filter((f) => FIELD_KEYS.includes(f));
    if (fields.length === 0) {
      return NextResponse.json({ error: "Choose at least one field to update." }, { status: 400 });
    }

    if (body.action === "preview") {
      return NextResponse.json(planImport(body.rows, await fetchCatalogue(), fields));
    }

    if (body.action !== "apply" || !Array.isArray(body.items) || body.items.length > MAX_APPLY) {
      return NextResponse.json({ error: "Invalid import request." }, { status: 400 });
    }

    // Read the products again so the write is based on what is live now, not on the preview.
    const live = await withRetry(() =>
      wcFetch<LiveProduct[]>("/products", {
        params: {
          include: body.items.map((i) => i.id).join(","),
          per_page: 100,
          status: "any",
          _fields: PRODUCT_FIELDS,
        },
      }),
    );
    const byId = new Map(live.map((p) => [p.id, p]));
    const failed: Array<{ sku: string; error: string }> = [];
    const updates: Array<Record<string, unknown>> = [];
    const skuById = new Map<number, string>();
    let updated = 0;

    for (const { id, row } of body.items) {
      const product = byId.get(id);
      if (!product || normaliseSku(product.sku) !== normaliseSku(row.sku)) {
        failed.push({ sku: row.sku, error: "Product changed on the website since the preview" });
        continue;
      }
      const { changes } = planProduct(row, product, fields);
      if (changes.length === 0) {
        updated += 1;
        continue;
      }
      skuById.set(id, row.sku);
      updates.push(buildUpdate(product, changes));
    }

    if (updates.length > 0) {
      const result = await withRetry(() =>
        wcFetch<BatchResult>("/products/batch", { method: "POST", body: { update: updates } }),
      );
      const byResult = new Map((result.update || []).map((r) => [r.id, r]));
      for (const [id, sku] of skuById) {
        const outcome = byResult.get(id);
        if (outcome && !outcome.error) updated += 1;
        else {
          console.error("[admin-dashboard] Import row failed", sku, outcome?.error);
          failed.push({ sku, error: "The website did not save this product. Import the file again to retry it" });
        }
      }
    }
    return NextResponse.json({ updated, failed });
  } catch (err) {
    return errorResponse(err, "The website could not process the import.");
  }
}
