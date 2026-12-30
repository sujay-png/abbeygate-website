/**
 * Adding products from a CSV. Every product is created as a draft, and only when its SKU
 * is not on the website, so uploading the same file twice adds nothing the second time.
 */
import type { CategoryRow } from "@/lib/categories";
import {
  buildUpdate,
  normaliseSku,
  type FieldKey,
  type ImportRow,
  type LiveProduct,
  type NewColumn,
  type SkippedRow,
} from "./product-import.ts";

export interface OptionGroup {
  id: number;
  name: string;
  terms: string[];
}

export interface StoreLists {
  categories: CategoryRow[];
  options: OptionGroup[];
}

export interface NewProduct {
  row: number;
  sku: string;
  name: string;
  price: string;
  categories: string[];
  options: string[];
  /** Values in the sheet that the website has no match for. The product is still added, without them. */
  unmatched: string[];
  /** The sheet puts it in Outlet. That halves the price, so it is left for a person to switch on. */
  outlet: boolean;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const plain = (name: string) => name.replace(/\s+/g, " ").trim().toLowerCase();

/** Exact match, or a term that starts the value, such as "A5" in "A5 Notebook". */
function findTerm(terms: string[], value: string): string | undefined {
  return (
    terms.find((t) => same(t, value)) ??
    // A "Pocket Wallet" is not a Pocket size.
    (/\bwallet\b/i.test(value) ? undefined : terms.find((t) => plain(value).startsWith(`${plain(t)} `)))
  );
}

function matchCategories(text: string, categories: CategoryRow[]) {
  const found = new Map<number, CategoryRow>();
  const unmatched: string[] = [];
  let outlet = false;
  for (const entry of text.split(",").map((e) => e.trim()).filter(Boolean)) {
    const parts = entry.split(">").map((p) => p.trim());
    if (same(parts[0], "Outlet")) {
      outlet = true;
      continue;
    }
    const byName = categories.filter((c) => same(c.name, parts[parts.length - 1]));
    const match =
      categories.find((c) => same(c.path, parts.join(" › "))) ?? (byName.length === 1 ? byName[0] : undefined);
    if (!match) {
      unmatched.push(entry);
      continue;
    }
    // Products on the website always sit in the parent category too.
    for (let c: CategoryRow | undefined = match; c; c = categories.find((p) => p.id === c!.parentId)) {
      found.set(c.id, c);
    }
  }
  return { found: [...found.values()], unmatched, outlet };
}

/** Sizes and layouts such as "Key Ring" are often not filters, so only the other two are reported. */
const OPTION_COLUMNS: Array<{ column: NewColumn; group: string; report: boolean }> = [
  { column: "collection", group: "Collection", report: true },
  { column: "colour", group: "Colour", report: true },
  { column: "size", group: "Size", report: false },
  { column: "layout", group: "Layout", report: false },
];

function matchRow(row: ImportRow, lists: StoreLists) {
  const { found, unmatched, outlet } = matchCategories(row.extra?.categories || "", lists.categories);
  const missing = unmatched.map((u) => `Category ${u}`);
  const attributes: Array<{ id: number; name: string; options: string[]; visible: boolean; variation: boolean }> = [];
  for (const { column, group, report } of OPTION_COLUMNS) {
    const value = row.extra?.[column];
    const target = lists.options.find((o) => same(o.name, group));
    if (!value || !target) continue;
    // Two-tone covers are written "Black-Red".
    const values = column === "colour" ? value.split(/\s*[-/,]\s*/).filter(Boolean) : [value];
    const options = new Set<string>();
    for (const v of values) {
      const term = column === "colour" ? target.terms.find((t) => same(t, v)) : findTerm(target.terms, v);
      if (term) options.add(term);
      else if (report) missing.push(`${group} ${v}`);
    }
    if (options.size > 0) {
      attributes.push({ id: target.id, name: target.name, options: [...options], visible: true, variation: false });
    }
  }
  return { categories: found, attributes, unmatched: missing, outlet };
}

/** Decides which rows are really new. Anything that might already be on the website is skipped. */
export function planNewProducts(
  rows: ImportRow[],
  live: Array<Pick<LiveProduct, "name" | "sku">>,
  lists: StoreLists,
): { add: NewProduct[]; skipped: SkippedRow[] } {
  const skus = new Set(live.map((p) => normaliseSku(p.sku)).filter(Boolean));
  const names = new Set(live.map((p) => plain(p.name)));
  const add: NewProduct[] = [];
  const skipped: SkippedRow[] = [];
  for (const row of rows) {
    const name = row.values.name || "";
    const skip = (reason: string) => skipped.push({ row: row.row, sku: row.sku, name, reason });
    if (skus.has(normaliseSku(row.sku))) skip("Already on the website");
    else if (/^(yes|hidden)$/i.test(row.extra?.live || "")) {
      skip("The sheet says this is already on the website, so its SKU probably needs correcting");
    } else if (names.has(plain(name))) skip("A product with this name is already on the website");
    else {
      const match = matchRow(row, lists);
      add.push({
        row: row.row,
        sku: row.sku,
        name,
        price: row.values.price || "",
        categories: match.categories.map((c) => c.path),
        options: match.attributes.map((a) => `${a.name}: ${a.options.join(", ")}`),
        unmatched: match.unmatched,
        outlet: match.outlet,
      });
    }
  }
  return { add, skipped };
}

/** WooCommerce body for one new draft. */
export function newProductPayload(row: ImportRow, fields: FieldKey[], lists: StoreLists): Record<string, unknown> {
  const { categories, attributes } = matchRow(row, lists);
  const changes = fields.flatMap((field) => {
    const to = row.values[field];
    return to === undefined ? [] : [{ field, from: "", to }];
  });
  const body = buildUpdate({ id: 0, name: "" }, changes);
  delete body.id;
  return {
    ...body,
    type: "simple",
    status: "draft",
    sku: row.sku,
    ...(categories.length > 0 ? { categories: categories.map((c) => ({ id: c.id })) } : {}),
    ...(attributes.length > 0 ? { attributes } : {}),
  };
}
