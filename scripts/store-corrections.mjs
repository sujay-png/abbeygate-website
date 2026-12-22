/**
 * One-off WooCommerce data corrections: Features tags, misaligned price tables, A6 Lewes description.
 *
 *   node scripts/store-corrections.mjs           Dry run. Writes scripts/store-corrections-review.csv only.
 *   node scripts/store-corrections.mjs --apply   Backs up every affected product to backups/, then updates the store.
 */
import fs from 'node:fs';

const APPLY = process.argv.includes('--apply');
const root = new URL('../', import.meta.url);
for (const file of ['.env.local', '.env']) {
  const path = new URL(file, root);
  if (fs.existsSync(path)) process.loadEnvFile(path);
}
const base = `${process.env.WOOCOMMERCE_STORE_URL.replace(/\/$/, '')}/wp-json/wc/v3`;
const auth = Buffer.from(`${process.env.WOOCOMMERCE_CONSUMER_KEY}:${process.env.WOOCOMMERCE_CONSUMER_SECRET}`).toString('base64');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function api(path, body, attempt = 1) {
  const res = await fetch(`${base}/${path}`, {
    method: body ? 'PUT' : 'GET',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  // The host answers 508/503 when it is out of resources: back off and try again.
  if ([502, 503, 504, 508, 429].includes(res.status) && attempt <= 5) {
    await sleep(attempt * 20_000);
    return api(path, body, attempt + 1);
  }
  if (!res.ok) throw new Error(`${path}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const products = [];
for (let page = 1; ; page += 1) {
  const batch = await api(`products?status=publish&per_page=100&page=${page}`);
  products.push(...batch);
  if (batch.length < 100) break;
}

const TIERS = 'b2bking_product_pricetiers_group_b2c';
const PRICE_TABLES = { _without_customisation_tiered_price: 'No-customisation prices', _uv_printing_tiered_price: 'UV print prices' };
const TABS = 'yikes_woo_products_tabs';
const A6_LEWES = 'SG-RD-F-21-E';

const meta = (p, key) => p.meta_data.find((m) => m.key === key && m.value);
const text = (html) => (html || '').replace(/<[^>]+>/g, ' ').replace(/&[^;\s]+;/g, ' ').replace(/\s+/g, ' ');
const changes = new Map(); // product id -> { product, body, rows }
function change(product, body, row) {
  const entry = changes.get(product.id) ?? { product, body: { meta_data: [] }, rows: [] };
  const { meta_data = [], ...rest } = body;
  Object.assign(entry.body, rest);
  entry.body.meta_data.push(...meta_data);
  entry.rows.push(row);
  changes.set(product.id, entry);
}

// 1. Features: only what the product's own description or Special Features tab states outright.
const FEATURES = [
  ['Elastic Strap', /elastic (strap|closure)/i],
  ['Pen Holder', /pen[ -]?(loop|holder)/i],
  ['Perimeter Stitching', /perimeter[ -]stitching/i],
  // Faux leather copy also says 'look and feel of real leather', so any mention of faux rules a product out.
  ['Real Leather', /^(?!.*(faux|vegan)).*(real|genuine) leather/i],
];
for (const p of products) {
  const tabs = meta(p, TABS)?.value;
  const special = Array.isArray(tabs) ? tabs.filter((t) => /special feature/i.test(t.title)).map((t) => t.content).join(' ') : '';
  const copy = text(`${p.short_description} ${p.description} ${special}`);
  const options = FEATURES.filter(([, pattern]) => pattern.test(copy)).map(([name]) => name);
  const current = p.attributes.find((a) => a.slug === 'pa_features')?.options ?? [];
  if (!options.length || options.every((o) => current.includes(o))) continue;
  const merged = [...new Set([...current, ...options])];
  // WooCommerce replaces the whole attribute list, so the existing ones are sent back unchanged.
  const others = p.attributes.filter((a) => a.slug !== 'pa_features');
  change(
    p,
    { attributes: [...others, { id: 7, visible: true, variation: false, position: others.length, options: merged }] },
    ['Features', current.join(' + '), merged.join(' + ')],
  );
}

// 2. Price tables that belong to a different product. Products sharing a standard tier table share
//    the other tables too, so the correct one is what most of that group has.
const tierMap = (value = '') => new Map(value.split(';').filter((s) => s.includes(':')).map((s) => s.split(':').map(Number)));
const groups = Map.groupBy(products, (p) => meta(p, TIERS)?.value);
for (const group of groups.values()) {
  for (const [key, label] of Object.entries(PRICE_TABLES)) {
    const counts = new Map();
    for (const p of group) {
      const value = meta(p, key)?.value;
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    const [correct, votes] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
    if (!correct || votes < 2) continue;
    for (const p of group) {
      const current = meta(p, key)?.value;
      // Same bulk price means the same table; a few only have an extra 10+ tier, which is left alone.
      if (current && tierMap(current).get(1000) === tierMap(correct).get(1000)) continue;
      change(p, { meta_data: [{ key, value: correct }] }, [label, current ?? '(missing)', correct]);
    }
  }
}

// 3. A6 Lewes notebook: same material wording as the A5 Lewes notebooks.
const a6 = products.find((p) => p.sku === A6_LEWES);
if (a6 && /dorchester|newhide/i.test(a6.short_description + a6.description + JSON.stringify(meta(a6, TABS)?.value))) {
  const short_description = '<p>A6 notebook in Red with a contemporary, vibrant faux leather cover. From our Lewes Collection.</p>';
  const description =
    '<p>Red Lewes A6 notebook. Our Lewes Collection is a contemporary and vibrant smooth grain faux leather, available in a wide range of colours. Smyth sewn sections give the notebook strength and durability, letting the pages lie flat when open. White feint ruled pages. Finished with a ribbon marker and elastic strap. The A6 size slips easily into a pocket or bag.</p>\n<p>Previously known as: SmoothGrain.</p>';
  const tabs = meta(a6, TABS).value.map((t) => ({
    ...t,
    content: t.content.replace(/Soft-touch Dorchester vegan leather with a premium, eco-friendly feel/i, 'Contemporary, vibrant smooth grain faux leather'),
  }));
  if (/dorchester|newhide/i.test(JSON.stringify(tabs))) console.warn('A6 Lewes: a product tab still mentions Dorchester or NewHide.');
  change(a6, { short_description, description, meta_data: [{ key: TABS, value: tabs }] }, [
    'Description',
    text(`${a6.short_description} ${a6.description}`),
    text(`${short_description} ${description}`),
  ]);
}

const csv = (cells) => cells.map((c) => `"${String(c).replaceAll('"', '""')}"`).join(',');
const rows = [...changes.values()].flatMap(({ product, rows }) => rows.map((row) => [product.id, product.sku, product.name, ...row]));
rows.sort((a, b) => a[3].localeCompare(b[3]) || a[2].localeCompare(b[2]));
fs.writeFileSync(
  new URL('scripts/store-corrections-review.csv', root),
  '﻿' + [['ID', 'SKU', 'Product', 'Change', 'Now', 'After'], ...rows].map(csv).join('\r\n'),
);
console.log(`${changes.size} products, ${rows.length} changes. See scripts/store-corrections-review.csv`);

if (APPLY) {
  const backup = new URL(`backups/wc_store_corrections.${new Date().toISOString().replace(/[:.]/g, '-')}.json`, root);
  fs.writeFileSync(backup, JSON.stringify([...changes.values()].map((c) => c.product), null, 2));
  for (const { product, body } of changes.values()) {
    // Reuse existing meta IDs so values are replaced, not duplicated.
    body.meta_data = body.meta_data.map((m) => ({ ...m, id: product.meta_data.find((e) => e.key === m.key)?.id }));
    await api(`products/${product.id}`, body);
    await sleep(3000); // Go easy on the live site.
    console.log(`Updated ${product.id} ${product.name}`);
  }
}
