import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildUpdate,
  decodeCsv,
  parseCsv,
  parseImport,
  planImport,
  undoCsv,
  type LiveProduct,
} from "./product-import.ts";

const live = (over: Partial<LiveProduct> = {}): LiveProduct => ({
  id: 1,
  name: "Red Notebook",
  sku: "AJ-RD",
  regular_price: "18.5",
  description: "<p>Lovely &amp; red.</p>\n",
  manage_stock: false,
  stock_quantity: null,
  meta_data: [
    { id: 7, key: "b2bking_product_pricetiers_group_b2c", value: "1:10.00;25:5.00;" },
    {
      id: 8,
      key: "yikes_woo_products_tabs",
      value: [
        { title: "Special Feature", id: "special-feature", content: "- Old" },
        { title: "Shipping", id: "shipping", content: "Next day" },
      ],
    },
  ],
  ...over,
});

test("reads quoted commas, quotes and line breaks", () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"1,""x""\r\ny",2\r\n'), [["a", "b"], ['1,"x"\r\ny', "2"]]);
  assert.throws(() => parseCsv('a\n"open'), /never closed/);
});

test("reads both Excel CSV encodings", () => {
  assert.equal(decodeCsv(new Uint8Array([0xa3, 0x35, 0x96]).buffer), "£5–");
  assert.equal(decodeCsv(new TextEncoder().encode("£5–").buffer as ArrayBuffer), "£5–");
});

test("stock import writes stock and nothing else", () => {
  const { rows, fields } = parseImport("SKU,Product Name,Current Stock,RRP (Inc VAT)\naj-rd ,New name,\"1,141\",99", "stock");
  const plan = planImport(rows, [live()], fields);
  assert.deepEqual(buildUpdate(live(), plan.changes[0].changes), { id: 1, manage_stock: true, stock_quantity: 1141 });
});

test("details import never writes stock", () => {
  const { fields } = parseImport("SKU,Product Name,Current Stock\nAJ-RD,New,5", "details");
  assert.deepEqual(fields, ["name"]);
});

test("blank stock is skipped, zero is applied, bad values are rejected", () => {
  const { rows, skipped } = parseImport("SKU,Stock\nA,\nB,0\nC,-3\nD,lots\nE,1.5", "stock");
  assert.deepEqual(rows.map((r) => [r.sku, r.values.stock]), [["B", "0"]]);
  assert.deepEqual(skipped.map((s) => s.sku), ["A", "C", "D", "E"]);
});

test("unknown and duplicate SKUs are skipped, never created", () => {
  const parsed = parseImport("SKU,Stock\nNEW,5\nDUP,1\ndup,2\nTWICE,3", "stock");
  assert.deepEqual(parsed.skipped.map((s) => s.sku), ["DUP", "dup"]);
  const plan = planImport(parsed.rows, [live({ sku: "TWICE" }), live({ id: 2, sku: "twice" })], ["stock"]);
  assert.equal(plan.changes.length, 0);
  assert.deepEqual(plan.skipped.map((s) => s.sku), ["NEW", "TWICE"]);
});

test("the NEW and Old SKU columns are never used for matching", () => {
  assert.throws(() => parseImport("NEW SKU 2027,Old SKU,Stock\nA,B,1", "stock"), /No "SKU" column/);
});

test("formatting-only differences are not changes", () => {
  const csv = "SKU,RRP (Inc VAT),Description,Tiered Price With Blocking (Qty:Price;) (Ex-VAT)\nAJ-RD,£18.50,Lovely & red.,1:10;25:5";
  const { rows, fields } = parseImport(csv, "details");
  assert.equal(planImport(rows, [live()], fields).unchanged, 1);
});

test("custom fields reuse their ID and other tabs are kept", () => {
  const { rows, fields } = parseImport('SKU,Specification (Accordion)\nAJ-RD,"• One\n• Two"', "details");
  const plan = planImport(rows, [live()], fields);
  assert.deepEqual(buildUpdate(live(), plan.changes[0].changes), {
    id: 1,
    meta_data: [
      {
        id: 8,
        key: "yikes_woo_products_tabs",
        value: [
          { title: "Special Feature", id: "special-feature", content: "- One\n- Two" },
          { title: "Shipping", id: "shipping", content: "Next day" },
        ],
      },
    ],
  });
});

test("the undo file restores the previous values", () => {
  const before = live({ manage_stock: true, stock_quantity: 12 });
  const { rows, fields } = parseImport("SKU,Stock\nAJ-RD,3", "stock");
  const plan = planImport(rows, [before], fields);
  const undo = parseImport(undoCsv(plan.changes), "stock");
  assert.equal(undo.rows[0].values.stock, "12");
});
