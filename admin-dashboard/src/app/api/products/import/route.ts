import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/api-error";
import { pickableCategories } from "@/lib/categories";
import { newProductPayload, planNewProducts, type StoreLists } from "@/lib/import/new-products";
import { fetchAttributes, fetchCategories } from "@/lib/store-lists";
import { wcFetch } from "@/lib/woocommerce";
import { decodeHtml } from "@/lib/wp-rest";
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
  | { action: "apply"; items: Array<{ id: number; row: ImportRow }>; fields: FieldKey[] }
  | { action: "preview-new"; rows: ImportRow[]; fields: FieldKey[] }
  | { action: "create"; rows: ImportRow[]; fields: FieldKey[] };

type BatchItem = { id: number; error?: { code?: string; message?: string } };
type BatchResult = { update?: BatchItem[]; create?: BatchItem[] };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const isBusy = (err: unknown) => err instanceof Error && /^WooCommerce (429|502|503|504|508)/.test(err.message);

/** Only for reads and updates. Updates set absolute values, so repeating one changes nothing. */
async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (err) {
      if (!isBusy(err) || attempt === 3) throw err;
      await sleep(attempt * 3000);
    }
  }
}

async function fetchCatalogue(fields = PRODUCT_FIELDS): Promise<LiveProduct[]> {
  const all: LiveProduct[] = [];
  for (let page = 1; ; page += 1) {
    const batch = await withRetry(() =>
      wcFetch<LiveProduct[]>("/products", {
        params: { per_page: 100, page, status: "any", orderby: "id", order: "asc", _fields: fields },
      }),
    );
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

async function fetchLists(): Promise<StoreLists> {
  const [categories, options] = await Promise.all([withRetry(fetchCategories), withRetry(fetchAttributes)]);
  return { categories: pickableCategories(categories), options };
}

/**
 * Adds drafts. A busy website can time out after it has saved, so every attempt first looks up
 * which SKUs exist and sends only the ones that do not.
 */
async function createProducts(rows: ImportRow[], fields: FieldKey[]) {
  const lists = await fetchLists();
  const failed: Array<{ sku: string; error: string }> = [];
  let created = 0;
  let todo = rows;
  for (let attempt = 1; ; attempt += 1) {
    const found = await withRetry(() =>
      wcFetch<LiveProduct[]>("/products", {
        params: { sku: todo.map((r) => r.sku).join(","), per_page: 100, status: "any", _fields: "id,sku" },
      }),
    );
    const existing = new Set(found.map((p) => normaliseSku(p.sku)));
    const already = todo.filter((r) => existing.has(normaliseSku(r.sku)));
    if (attempt === 1) failed.push(...already.map((r) => ({ sku: r.sku, error: "Already on the website" })));
    else created += already.length;
    todo = todo.filter((r) => !existing.has(normaliseSku(r.sku)));
    if (todo.length === 0) return { created, failed };
    try {
      const result = await wcFetch<BatchResult>("/products/batch", {
        method: "POST",
        body: { create: todo.map((row) => newProductPayload(row, fields, lists)) },
      });
      // Results come back in the order they were sent.
      todo.forEach((row, i) => {
        const outcome = result.create?.[i];
        if (outcome?.id && !outcome.error) created += 1;
        else {
          console.error("[admin-dashboard] New product failed", row.sku, outcome?.error);
          failed.push({ sku: row.sku, error: "The website did not add this product. Upload the file again to retry it" });
        }
      });
      return { created, failed };
    } catch (err) {
      if (!isBusy(err) || attempt === 3) throw err;
      await sleep(attempt * 3000);
    }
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

    if (body.action === "preview-new") {
      const [live, lists] = await Promise.all([fetchCatalogue("id,name,sku"), fetchLists()]);
      return NextResponse.json(
        planNewProducts(body.rows, live.map((p) => ({ sku: p.sku, name: decodeHtml(p.name) })), lists),
      );
    }

    if (body.action === "create") {
      const valid =
        Array.isArray(body.rows) &&
        body.rows.length > 0 &&
        body.rows.length <= MAX_APPLY &&
        body.rows.every((r) => r.sku?.trim() && !r.sku.includes(",") && r.values?.name && r.values.price);
      if (!valid) return NextResponse.json({ error: "Invalid import request." }, { status: 400 });
      return NextResponse.json(await createProducts(body.rows, fields));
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
