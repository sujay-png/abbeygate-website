import assert from "node:assert/strict";
import { test } from "node:test";
import { columnGuide, templateCsv } from "./columns.ts";
import { newProductPayload, planNewProducts, type StoreLists } from "./new-products.ts";
import { parseCsv, parseImport, toCsv } from "./product-import.ts";

const category = (id: number, name: string, parentId: number, path: string) => ({
  id, name, parentId, path, slug: name.toLowerCase(), count: 0, depth: parentId ? 1 : 0,
});
const lists: StoreLists = {
  categories: [
    category(1, "Notebooks", 0, "Notebooks"),
    category(2, "A5 Notebooks", 1, "Notebooks › A5 Notebooks"),
    category(3, "Custom Gifts", 0, "Custom Gifts"),
    category(4, "Card Holders", 3, "Custom Gifts › Card Holders"),
  ],
  options: [
    { id: 1, name: "Colour", terms: ["Black", "Red", "Royal Blue"] },
    { id: 2, name: "Size", terms: ["A5", "Pocket"] },
  ],
};
const HEAD = ["SKU", "Product Name", "RRP (Inc VAT)", "Categories", "Variant Colour", "Product Size", "Current Stock", "Live on abbeygate-business.com"];
const parse = (...rows: string[][]) => parseImport(toCsv([HEAD, ...rows]), "new");

test("a new product is a draft with matched categories, their parents and filters", () => {
  const { rows, fields } = parse(["N-1", "Notebook", "18.49", "Notebooks > A5 Notebooks, Gifts > Card Holders, Nope", "Black-Red", "A5 Notebook", "5", "No"]);
  const { add } = planNewProducts(rows, [], lists);
  assert.deepEqual(add[0].unmatched, ["Category Nope"]);
  const body = newProductPayload(rows[0], fields, lists);
  assert.equal(body.status, "draft");
  assert.equal(body.sku, "N-1");
  assert.equal(body.regular_price, "18.49");
  assert.equal(body.stock_quantity, 5);
  assert.equal("id" in body, false);
  assert.deepEqual(body.categories, [{ id: 2 }, { id: 1 }, { id: 4 }, { id: 3 }]);
  assert.deepEqual((body.attributes as Array<{ options: string[] }>).map((a) => a.options), [["Black", "Red"], ["A5"]]);
});

test("anything that may already be on the website is skipped", () => {
  const { rows } = parse(
    ["n-1", "One", "1", "", "", "", "", "No"],
    ["N-2", "Two", "1", "", "", "", "", "Yes"],
    ["N-3", "Three", "1", "", "", "", "", ""],
    ["N-4", "Four", "1", "", "", "", "", ""],
  );
  const plan = planNewProducts(rows, [{ sku: "N-1", name: "x" }, { sku: "Z", name: "three" }], lists);
  assert.deepEqual(plan.add.map((a) => a.sku), ["N-4"]);
  assert.equal(plan.skipped.length, 3);
});

test("Outlet is reported, never switched on", () => {
  const { rows, fields } = parse(["N-1", "One", "1", "Outlet, Notebooks"]);
  const [product] = planNewProducts(rows, [], lists).add;
  assert.equal(product.outlet, true);
  assert.deepEqual(product.unmatched, []);
  assert.deepEqual(newProductPayload(rows[0], fields, lists).categories, [{ id: 1 }]);
});

test("name and price are needed", () => {
  assert.throws(() => parseImport("SKU,Product Name\nA,B\n", "new"), /RRP/);
  const { rows, skipped } = parse(["N-1", "", "1"], ["N-2", "Two", ""]);
  assert.equal(rows.length, 0);
  assert.equal(skipped.length, 2);
});

test("a pocket wallet is not given the Pocket size", () => {
  const { rows } = parse(["N-1", "One", "1", "", "", "Pocket Wallet with Clasp"], ["N-2", "Two", "1", "", "", "Pocket Diary"]);
  assert.deepEqual(planNewProducts(rows, [], lists).add.map((a) => a.options), [[], ["Size: Pocket"]]);
});

test("every template is accepted by its own upload", () => {
  for (const mode of ["stock", "details", "new"] as const) {
    const guide = columnGuide(mode);
    assert.deepEqual(parseCsv(templateCsv(mode))[0], guide.map((c) => c.heading));
    const parsed = parseImport(toCsv([guide.map((c) => c.heading), guide.map((c) => c.example)]), mode);
    assert.deepEqual(parsed.ignoredColumns, []);
    assert.deepEqual(parsed.skipped, []);
    assert.equal(parsed.rows.length, 1);
  }
});
