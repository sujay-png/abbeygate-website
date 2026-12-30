/**
 * CSV product import: parsing, column mapping and change planning.
 * Pure functions with no network access, shared by the import modal and the API route.
 *
 * Rules that keep imports safe:
 *  - Products are matched on SKU only. The sheet's product ID is never trusted.
 *  - Stock and details imports only update. Creating is a separate mode, in new-products.ts.
 *  - A blank cell means "leave alone", never "clear" or "zero".
 */

export type ImportMode = "stock" | "details" | "new";

export type FieldKey =
  | "stock"
  | "lowStock"
  | "name"
  | "price"
  | "weight"
  | "shortDescription"
  | "description"
  | "specification"
  | "delivery"
  | "quality"
  | "tiersBlocking"
  | "tiersPlain"
  | "tiersDigital"
  | "seoTitle"
  | "seoDescription"
  | "hex";

type FieldKind = "integer" | "decimal" | "tiers" | "text";

interface FieldDef {
  label: string;
  mode: Exclude<ImportMode, "new">;
  kind: FieldKind;
  /** Accepted column headings, best match first. The first one is used when writing a CSV. */
  headers: string[];
  /** WooCommerce custom fields holding this value. */
  meta?: string[];
  /** Product page accordion tab holding this value. */
  tab?: { title: string; id: string; matches: string[] };
}

export const FIELDS: Record<FieldKey, FieldDef> = {
  stock: {
    label: "Stock",
    mode: "stock",
    kind: "integer",
    headers: ["Current Stock", "Stock", "Stock Quantity", "Stock Qty", "Free in Walsall", "Free in Walsall (Outlet Stock)"],
  },
  lowStock: {
    label: "Low stock level",
    mode: "stock",
    kind: "integer",
    headers: ["Low Stock Level", "Low Stock Threshold", "Low Stock Amount"],
  },
  name: { label: "Name", mode: "details", kind: "text", headers: ["Product Name", "Name"] },
  price: {
    label: "RRP (inc VAT)",
    mode: "details",
    kind: "decimal",
    headers: ["RRP (Inc VAT)", "Regular Price", "Price"],
  },
  weight: { label: "Weight (kg)", mode: "details", kind: "decimal", headers: ["Weight", "Weight (kg)"] },
  shortDescription: {
    label: "Short description",
    mode: "details",
    kind: "text",
    headers: ["Short Description (Top of Page)", "Short Description"],
  },
  description: {
    label: "Description",
    mode: "details",
    kind: "text",
    headers: ["Description (Accordion)", "Description"],
  },
  specification: {
    label: "Specification",
    mode: "details",
    kind: "text",
    headers: ["Specification (Accordion)"],
    tab: { title: "Special Feature", id: "special-feature", matches: ["special feature", "special features"] },
  },
  delivery: {
    label: "Delivery",
    mode: "details",
    kind: "text",
    headers: ["Delivery (Accordion)"],
    tab: { title: "Shipping", id: "shipping", matches: ["shipping", "delivery"] },
    meta: ["delivery_accordion"],
  },
  quality: {
    label: "Quality information",
    mode: "details",
    kind: "text",
    headers: ["Quality Information (Accordion)"],
    tab: { title: "Quality Information", id: "quality-information", matches: ["quality information"] },
    meta: ["quality_information_accordion"],
  },
  tiersPlain: {
    label: "Tier prices: no customisation",
    mode: "details",
    kind: "tiers",
    headers: ["Tiered Price Without Customisation (Qty:Price;) (Excluding VAT)"],
    meta: ["_without_customisation_tiered_price"],
  },
  tiersBlocking: {
    label: "Tier prices: blocking",
    mode: "details",
    kind: "tiers",
    headers: ["Tiered Price With Blocking (Qty:Price;) (Ex-VAT)"],
    meta: ["b2bking_product_pricetiers_group_b2c"],
  },
  tiersDigital: {
    label: "Tier prices: digital print",
    mode: "details",
    kind: "tiers",
    headers: ["Tiered Price Including Digital Print (Qty:Price;) (Ex-VAT)"],
    meta: ["_uv_printing_tiered_price"],
  },
  seoTitle: {
    label: "SEO title",
    mode: "details",
    kind: "text",
    headers: ["SEO Page Title"],
    meta: ["abbeygate_seo_title", "rank_math_title"],
  },
  seoDescription: {
    label: "SEO description",
    mode: "details",
    kind: "text",
    headers: ["SEO Meta Description"],
    meta: ["abbeygate_seo_description", "rank_math_description"],
  },
  hex: {
    label: "Colour swatch",
    mode: "details",
    kind: "text",
    headers: ["Cover Variant Hex Ref"],
    meta: ["hex_value"],
  },
};

export const FIELD_KEYS = Object.keys(FIELDS) as FieldKey[];

/** Columns read only when adding new products. */
export const NEW_COLUMNS = {
  categories: ["Categories"],
  collection: ["Collection Name", "Collection"],
  colour: ["Variant Colour", "Colour"],
  size: ["Product Size", "Size"],
  layout: ["Page Layout", "Layout"],
  live: ["Live on abbeygate-business.com"],
} satisfies Record<string, string[]>;

export type NewColumn = keyof typeof NEW_COLUMNS;

const SKU_HEADERS = ["SKU", "Current SKU on Abbeygate Business"];
const NAME_HEADERS = ["Product Name", "Name"];
const TABS_META = "yikes_woo_products_tabs";
const NO_VALUE = new Set(["", "n/a", "#n/a"]);

export interface ImportRow {
  /** Row number as shown in Excel (row 1 is the header). */
  row: number;
  sku: string;
  name: string;
  values: Partial<Record<FieldKey, string>>;
  /** Filled only when adding new products. */
  extra?: Partial<Record<NewColumn, string>>;
}

export interface SkippedRow {
  row: number;
  sku: string;
  name: string;
  reason: string;
}

export interface ParsedImport {
  rows: ImportRow[];
  skipped: SkippedRow[];
  /** Fields found in the file for this mode. */
  fields: FieldKey[];
  ignoredColumns: string[];
}

export interface LiveProduct {
  id: number;
  name: string;
  sku?: string;
  status?: string;
  regular_price?: string;
  weight?: string;
  description?: string;
  short_description?: string;
  manage_stock?: boolean | string;
  stock_quantity?: number | null;
  low_stock_amount?: number | null;
  meta_data?: Array<{ id?: number; key: string; value: unknown }>;
}

export interface FieldChange {
  field: FieldKey;
  from: string;
  to: string;
}

export interface ProductChange {
  id: number;
  sku: string;
  row: number;
  name: string;
  changes: FieldChange[];
}

export const normaliseSku = (sku: string | undefined) => (sku || "").trim().toLowerCase();
const normaliseHeader = (h: string) => h.replace(/\s+/g, " ").trim().toLowerCase();

/** Excel's plain "CSV" is Windows-1252 and "CSV UTF-8" is UTF-8. Read either without mangling £, – or •. */
export function decodeCsv(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** RFC 4180 parser. Quoted cells may contain commas, quotes and line breaks. */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else quoted = false;
    } else if (ch === '"' && cell === "") {
      quoted = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (quoted) throw new Error("This CSV is incomplete: a quoted cell is never closed. Export it again.");
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export function toCsv(rows: Array<Array<string | number>>): string {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

const TIERS = /^\d+:\d+(\.\d+)?(;\d+:\d+(\.\d+)?)*;?$/;

/** Validated value, or an error explaining what is wrong with the cell. */
function cleanValue(field: FieldKey, raw: string): { value: string } | { error: string } {
  const { kind, label } = FIELDS[field];
  const text = raw.trim();
  if (field === "hex") return { value: text.replace(/#/g, "") };
  if (kind === "text") {
    // The product page builds its bullet lists from "- " lines.
    return { value: text.replace(/\r\n?/g, "\n").replace(/^[ \t]*•[ \t]*/gm, "- ") };
  }
  if (kind === "tiers") {
    const tiers = text.replace(/\s/g, "");
    return TIERS.test(tiers)
      ? { value: tiers.endsWith(";") ? tiers : `${tiers};` }
      : { error: `${label}: "${text}" is not in Qty:Price; format` };
  }
  const number = text.replace(/[£\s]/g, "").replace(/,(?=\d{3}(\D|$))/g, "");
  if (kind === "integer") {
    return /^\d+(\.0+)?$/.test(number)
      ? { value: String(parseInt(number, 10)) }
      : { error: `${label}: "${text}" is not a whole number of 0 or more` };
  }
  return /^\d+(\.\d+)?$/.test(number) && Number(number) > 0
    ? { value: number }
    : { error: `${label}: "${text}" is not a number above 0` };
}

export function parseImport(csv: string, mode: ImportMode): ParsedImport {
  const table = parseCsv(csv);
  const header = (table[0] || []).map(normaliseHeader);
  const find = (names: string[]) => {
    for (const name of names) {
      const at = header.indexOf(normaliseHeader(name));
      if (at !== -1) return at;
    }
    return -1;
  };

  const skuAt = find(SKU_HEADERS);
  if (skuAt === -1) {
    throw new Error('No "SKU" column found. The first row must contain the column headings.');
  }
  const nameAt = find(NAME_HEADERS);
  const columns = new Map<FieldKey, number>();
  for (const key of FIELD_KEYS) {
    if (mode !== "new" && FIELDS[key].mode !== mode) continue;
    const at = find(FIELDS[key].headers);
    if (at !== -1) columns.set(key, at);
  }
  if (columns.size === 0) {
    throw new Error(
      mode === "stock"
        ? 'No stock column found. Add a "Current Stock" column.'
        : "No product detail columns found in this file.",
    );
  }

  if (mode === "new") {
    const missing = (["name", "price"] as const).filter((key) => !columns.has(key));
    if (missing.length > 0) {
      const names = missing.map((key) => `"${FIELDS[key].headers[0]}"`).join(" and ");
      throw new Error(`New products also need a ${names} column.`);
    }
  }
  const extras = new Map<NewColumn, number>();
  if (mode === "new") {
    for (const key of Object.keys(NEW_COLUMNS) as NewColumn[]) {
      const at = find(NEW_COLUMNS[key]);
      if (at !== -1) extras.set(key, at);
    }
  }

  const used = new Set([skuAt, nameAt, ...columns.values(), ...extras.values()]);
  const ignoredColumns = (table[0] || [])
    .filter((h, i) => h.trim() && !used.has(i))
    .map((h) => h.replace(/\s+/g, " ").trim());

  const rows: ImportRow[] = [];
  const skipped: SkippedRow[] = [];
  table.slice(1).forEach((cells, index) => {
    if (cells.every((c) => !c.trim())) return;
    const at = { row: index + 2, sku: (cells[skuAt] || "").trim(), name: (cells[nameAt] || "").trim() };
    if (!at.sku) {
      skipped.push({ ...at, reason: "No SKU" });
      return;
    }
    if (mode === "new" && at.sku.includes(",")) {
      skipped.push({ ...at, reason: "A SKU cannot contain a comma" });
      return;
    }
    const values: ImportRow["values"] = {};
    const errors: string[] = [];
    for (const [key, column] of columns) {
      const raw = cells[column] || "";
      if (NO_VALUE.has(raw.trim().toLowerCase())) continue;
      const result = cleanValue(key, raw);
      if ("error" in result) errors.push(result.error);
      else values[key] = result.value;
    }
    if (mode === "new") {
      const blank = (["name", "price"] as const).filter((key) => !values[key]);
      if (errors.length === 0 && blank.length > 0) {
        skipped.push({ ...at, reason: `${blank.map((key) => FIELDS[key].label).join(" and ")} is blank` });
        return;
      }
    }
    if (errors.length > 0) skipped.push({ ...at, reason: errors.join("; ") });
    else if (Object.keys(values).length === 0) {
      skipped.push({ ...at, reason: mode === "stock" ? "Stock is blank" : "Nothing to import" });
    } else if (mode === "new") {
      const extra: ImportRow["extra"] = {};
      for (const [key, column] of extras) {
        const raw = (cells[column] || "").trim();
        if (!NO_VALUE.has(raw.toLowerCase())) extra[key] = raw;
      }
      rows.push({ ...at, values, extra });
    } else rows.push({ ...at, values });
  });

  // A SKU listed twice is ambiguous, so neither row is used.
  const seen = new Map<string, number>();
  rows.forEach((r) => seen.set(normaliseSku(r.sku), (seen.get(normaliseSku(r.sku)) || 0) + 1));
  const unique = rows.filter((r) => {
    if (seen.get(normaliseSku(r.sku)) === 1) return true;
    skipped.push({ row: r.row, sku: r.sku, name: r.name, reason: "SKU appears more than once in the file" });
    return false;
  });

  return {
    rows: unique,
    skipped: skipped.sort((a, b) => a.row - b.row),
    fields: [...columns.keys()],
    ignoredColumns,
  };
}

type Tab = { title: string; id?: string; content: string };

function readMeta(product: LiveProduct, key: string) {
  const all = (product.meta_data || []).filter((m) => m.key === key);
  return all.find((m) => m.value) ?? all[0];
}

function readTabs(product: LiveProduct): Tab[] {
  const value = readMeta(product, TABS_META)?.value;
  return Array.isArray(value) ? (value as Tab[]) : [];
}

const isTab = (field: FieldKey, tab: Tab) =>
  FIELDS[field].tab!.matches.includes((tab.title || "").trim().toLowerCase());

export function currentValue(product: LiveProduct, field: FieldKey): string {
  switch (field) {
    case "stock":
      return product.manage_stock === true && typeof product.stock_quantity === "number"
        ? String(product.stock_quantity)
        : "";
    case "lowStock":
      return typeof product.low_stock_amount === "number" ? String(product.low_stock_amount) : "";
    case "name":
      return product.name || "";
    case "price":
      return product.regular_price || "";
    case "weight":
      return product.weight || "";
    case "shortDescription":
      return product.short_description || "";
    case "description":
      return product.description || "";
    default: {
      if (FIELDS[field].tab) return readTabs(product).find((t) => isTab(field, t))?.content || "";
      return String(readMeta(product, FIELDS[field].meta![0])?.value ?? "");
    }
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", pound: "£" };

/** Comparable form, so formatting-only differences are not reported as changes. */
function comparable(field: FieldKey, value: string): string {
  const { kind } = FIELDS[field];
  if (kind === "integer" || kind === "decimal") return value === "" ? "" : String(Number(value));
  if (kind === "tiers") {
    return value
      .split(";")
      .filter((t) => t.trim())
      .map((t) => t.split(":").map(Number).join(":"))
      .join(";");
  }
  const text = value
    .replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match)
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
  return field === "hex" ? text.toLowerCase().replace(/#/g, "") : text;
}

export function planProduct(row: ImportRow, live: LiveProduct, fields: FieldKey[]): ProductChange {
  const changes: FieldChange[] = [];
  for (const field of fields) {
    const to = row.values[field];
    if (to === undefined) continue;
    const from = currentValue(live, field);
    if (comparable(field, from) !== comparable(field, to)) changes.push({ field, from, to });
  }
  return { id: live.id, sku: live.sku || row.sku, row: row.row, name: live.name, changes };
}

/** WooCommerce batch-update item containing only what changed. */
export function buildUpdate(live: LiveProduct, changes: FieldChange[]): Record<string, unknown> {
  const update: Record<string, unknown> = { id: live.id };
  const meta: Array<{ id?: number; key: string; value: unknown }> = [];
  // Reusing the existing meta ID replaces the value instead of adding a second copy.
  const setMeta = (key: string, value: unknown) =>
    meta.push({ ...(readMeta(live, key)?.id ? { id: readMeta(live, key)!.id } : {}), key, value });

  let tabs: Tab[] | null = null;
  for (const { field, to } of changes) {
    switch (field) {
      case "stock":
        // WooCommerce works out in stock / out of stock from the quantity.
        update.manage_stock = true;
        update.stock_quantity = Number(to);
        break;
      case "lowStock":
        update.low_stock_amount = Number(to);
        break;
      case "name":
        update.name = to;
        break;
      case "price":
        update.regular_price = to;
        break;
      case "weight":
        update.weight = to;
        break;
      case "shortDescription":
        update.short_description = to;
        break;
      case "description":
        update.description = to;
        break;
      default: {
        const { tab, meta: keys = [] } = FIELDS[field];
        if (tab) {
          tabs ??= readTabs(live);
          tabs = tabs.some((t) => isTab(field, t))
            ? tabs.map((t) => (isTab(field, t) ? { ...t, content: to } : t))
            : [...tabs, { title: tab.title, id: tab.id, content: to }];
        }
        keys.forEach((key) => setMeta(key, to));
      }
    }
  }
  if (tabs) setMeta(TABS_META, tabs);
  if (meta.length > 0) update.meta_data = meta;
  return update;
}

/** Match file rows to live products by SKU. Anything uncertain is skipped with a reason. */
export function planImport(rows: ImportRow[], live: LiveProduct[], fields: FieldKey[]) {
  const bySku = new Map<string, LiveProduct[]>();
  for (const p of live) {
    const sku = normaliseSku(p.sku);
    if (sku) bySku.set(sku, [...(bySku.get(sku) || []), p]);
  }
  const changes: ProductChange[] = [];
  const skipped: SkippedRow[] = [];
  let unchanged = 0;
  for (const row of rows) {
    const matches = bySku.get(normaliseSku(row.sku)) || [];
    if (matches.length !== 1) {
      skipped.push({
        row: row.row,
        sku: row.sku,
        name: row.name,
        reason: matches.length === 0 ? "SKU is not on the website" : "SKU is on more than one website product",
      });
      continue;
    }
    const plan = planProduct(row, matches[0], fields);
    if (plan.changes.length > 0) changes.push(plan);
    else unchanged += 1;
  }
  return { changes, skipped, unchanged };
}

/** The values an import is about to replace, in a CSV that can itself be imported. */
export function undoCsv(changes: ProductChange[]): string {
  const fields = FIELD_KEYS.filter((f) => changes.some((c) => c.changes.some((x) => x.field === f)));
  const hasName = fields.includes("name");
  return toCsv([
    ["SKU", ...(hasName ? [] : ["Product Name"]), ...fields.map((f) => FIELDS[f].headers[0])],
    ...changes.map((c) => [
      c.sku,
      ...(hasName ? [] : [c.name]),
      ...fields.map((f) => c.changes.find((x) => x.field === f)?.from ?? ""),
    ]),
  ]);
}
