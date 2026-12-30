import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCsv, parseImport, planImport, type LiveProduct } from "./product-import.ts";
import { productDetails, productListCsv, type ListedProduct } from "./product-list.ts";

const live: LiveProduct = {
  id: 1,
  name: "Red Notebook, Strap &amp; Loop – Red",
  sku: "AJ-RD",
  regular_price: "18.5",
  weight: "0.243",
  short_description: "<p>A red notebook.</p>",
  description: "<p>Lovely &amp; red, with a \"soft\" cover.</p>",
  manage_stock: true,
  stock_quantity: 5,
  low_stock_amount: 3,
  meta_data: [
    { id: 7, key: "b2bking_product_pricetiers_group_b2c", value: "1:10.00;25:5.00;" },
    { id: 8, key: "yikes_woo_products_tabs", value: [{ title: "Special Feature", id: "x", content: "- White paper\n- Ribbon" }] },
    { id: 10, key: "hex_value", value: "003366 / AF272F" },
    { id: 9, key: "abbeygate_seo_title", value: "Red Notebook | Abbeygate" },
  ],
};
const listed: ListedProduct = {
  id: 1,
  sku: "AJ-RD",
  name: "Red Notebook, Strap & Loop – Red",
  price: 18.5,
  stockQty: 5,
  lowStockAt: 3,
  status: "publish",
  attributes: { Colour: ["Red"], Features: ["Pen Holder", "Elastic Strap"] },
  photos: [{ src: "https://x.test/1.jpg" }, { src: "https://x.test/2.jpg" }],
  categories: ["Notebooks > A5 Notebooks"],
};

test("the product list holds every detail", () => {
  const [head, row] = parseCsv(productListCsv([listed], [productDetails(live)]).replace(/^\uFEFF/, ""));
  const at = (name: string) => row[head.indexOf(name)];
  assert.equal(at("SKU"), "AJ-RD");
  assert.equal(at("Status"), "Live");
  assert.equal(at("Colour"), "Red");
  assert.equal(at("Size"), "");
  assert.equal(at("Features"), "Pen Holder, Elastic Strap");
  assert.equal(at("Weight"), "0.243");
  assert.equal(at("Tiered Price With Blocking (Qty:Price;) (Ex-VAT)"), "1:10.00;25:5.00;");
  assert.equal(at("Cover Variant Hex Ref"), "#003366 / #AF272F");
  assert.equal(at("Specification (Accordion)"), "• White paper\n• Ribbon");
  assert.equal(at("SEO Page Title"), "Red Notebook | Abbeygate");
  assert.equal(at("Photos"), "https://x.test/1.jpg\nhttps://x.test/2.jpg");
});

test("uploading an unedited product list changes nothing", () => {
  const csv = productListCsv([listed], [productDetails(live)]).replace(/^\uFEFF/, "");
  for (const mode of ["stock", "details"] as const) {
    const parsed = parseImport(csv, mode);
    assert.deepEqual(parsed.skipped, []);
    assert.deepEqual(planImport(parsed.rows, [live], parsed.fields).changes, []);
  }
});

test("a cell never starts as an Excel formula", () => {
  const csv = productListCsv([{ ...listed, name: "=1+1" }], []);
  assert.ok(csv.includes("AJ-RD,'=1+1,"));
});
