import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { usedByWebsite } from "./collections.ts";

const routes = new URL("../../../src/data/category-routes.ts", import.meta.url);

test("every category with a website page is protected from deletion", { skip: !existsSync(routes) }, () => {
  const source = readFileSync(routes, "utf8");
  const ids = [...source.matchAll(/ategoryIds?"?: *([^\n]*)/g)]
    .flatMap((m) => m[1].match(/\d+/g) || [])
    .map(Number)
    .filter((id) => id > 0 && id < 990000);
  assert.ok(ids.length > 20);
  assert.deepEqual(ids.filter((id) => !usedByWebsite({ id, slug: "" })), []);
  assert.ok(usedByWebsite({ id: 125, slug: "foil-blocked" }), "sets the price of foil-blocked products");
  for (const [, slug] of source.matchAll(/categorySlug"?: *"([^"]+)"/g)) assert.ok(usedByWebsite({ id: 0, slug }));
});

test("other categories can be deleted", () => {
  assert.equal(usedByWebsite({ id: 199, slug: "diaries-notebooks-sale" }), false);
});
