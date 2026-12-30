"use client";

import React, { useMemo, useState } from "react";
import { Copy, Download, RotateCcw } from "lucide-react";
import { Badge, Button, Card, Empty, SearchBox, Tabs, inputClass } from "@/components/ui";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import { useAdminStore } from "@/context/AdminStoreContext";
import { StockInput } from "@/features/inventory/StockInput";
import { useProductActions } from "@/features/inventory/useProductActions";
import { useCollections } from "@/features/inventory/useCollections";
import { api, messageOf } from "@/lib/api-client";
import { categoryTree, pickableCategories } from "@/lib/categories";
import { type CollectionKey } from "@/lib/collections";
import { formatGBP, getStockMeta } from "@/lib/format";
import { productListCsv, type ProductDetails } from "@/lib/import/product-list";
import type { Product } from "@/types/admin";

export type ProductTab = "all" | "publish" | "draft" | "outlet" | "bestSellers" | "low" | "out" | "trash";

const COLLECTION_BUTTONS: Array<{ key: CollectionKey; label: string; on: string }> = [
  { key: "outlet", label: "Outlet", on: "border-brand-outlet bg-brand-outlet text-white" },
  { key: "bestSellers", label: "Best Seller", on: "border-brand-gold bg-brand-gold text-brand-primary-dark" },
];

// Sized by the list's own width, not the screen's: a table when it fits, two lines below that, a card on phones.
const ROW_COLUMNS = "gap-x-4 @min-[860px]:grid-cols-[18px_minmax(0,1fr)_72px_150px_184px_112px] @min-[1040px]:grid-cols-[18px_minmax(0,1fr)_72px_150px_184px_184px]";

export function ManageProductsView({
  tab,
  onTabChange,
  onEditProduct,
}: {
  tab: ProductTab;
  onTabChange: (tab: ProductTab) => void;
  onEditProduct: (product: Product) => void;
}) {
  const { state, putProduct, notify, confirmAction } = useAdminStore();
  const collections = useCollections();
  const { duplicate, deleteForever } = useProductActions();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [downloading, setDownloading] = useState(false);

  const outletId = collections.idOf("outlet");
  const bestId = collections.idOf("bestSellers");

  const byTab = useMemo(() => {
    const live = state.products.filter((p) => p.status !== "trash");
    const inCategory = (id?: number) => live.filter((p) => id !== undefined && p.categoryIds.includes(id));
    return {
      all: live,
      publish: live.filter((p) => p.status === "publish"),
      draft: live.filter((p) => p.status === "draft"),
      outlet: inCategory(outletId),
      bestSellers: inCategory(bestId),
      low: live.filter((p) => getStockMeta(p).key === "low"),
      out: live.filter((p) => getStockMeta(p).key === "out"),
      trash: state.products.filter((p) => p.status === "trash"),
    } satisfies Record<ProductTab, Product[]>;
  }, [state.products, outletId, bestId]);

  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = byTab[tab].filter(
    (p) =>
      (!category || p.categoryIds.includes(Number(category))) &&
      words.every((w) => `${p.name} ${p.sku}`.toLowerCase().includes(w)),
  );
  const pager = usePagination(filtered);
  const picked = filtered.filter((p) => selected.includes(p.id));
  const pageIds = pager.pageItems.map((p) => p.id);
  const pagePicked = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));

  const restore = (p: Product) =>
    confirmAction({
      title: "Restore this product?",
      message: `“${p.name}” will come back as a draft, so customers will not see it until you publish it.`,
      confirmLabel: "Restore",
      onConfirm: async () => {
        putProduct(await api<Product>(`/api/products/${p.id}`, "PUT", { status: "draft" }));
        notify("Product restored to Drafts.");
      },
    });

  const exportCsv = async () => {
    setDownloading(true);
    try {
      const details = await api<ProductDetails[]>(`/api/products/export${tab === "trash" ? "?bin=1" : ""}`);
      const loaded = new Set(details.map((d) => d.id));
      if (filtered.some((p) => !loaded.has(p.id))) {
        throw new Error("Some products have changed. Click Refresh, then download the list again.");
      }
      const paths = new Map(categoryTree(state.categories).map((c) => [c.id, c.path]));
      const listed = filtered.map((p) => ({
        ...p,
        categories: p.categoryIds.flatMap((id) => paths.get(id) ?? []),
      }));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([productListCsv(listed, details)], { type: "text/csv" }));
      a.download = "abbeygate-products.csv";
      a.click();
      URL.revokeObjectURL(a.href);
      notify(`Downloaded ${filtered.length} ${filtered.length === 1 ? "product" : "products"}.`);
    } catch (err) {
      notify(messageOf(err));
    } finally {
      setDownloading(false);
    }
  };

  const reset = () => {
    pager.setPage(1);
    setSelected([]);
  };

  return (
    <Card>
      <Tabs
        label="Show products"
        value={tab}
        onChange={(id) => {
          onTabChange(id);
          reset();
        }}
        tabs={[
          { id: "all", label: "All", count: byTab.all.length },
          { id: "publish", label: "Live", count: byTab.publish.length },
          { id: "draft", label: "Drafts", count: byTab.draft.length },
          { id: "outlet", label: "Outlet", count: byTab.outlet.length },
          { id: "bestSellers", label: "Best Sellers", count: byTab.bestSellers.length },
          { id: "low", label: "Low stock", count: byTab.low.length },
          { id: "out", label: "Out of stock", count: byTab.out.length },
          { id: "trash", label: "Bin", count: byTab.trash.length },
        ]}
      />

      <div className="flex flex-wrap items-center gap-3 border-b border-brand-line px-5 py-4">
        <SearchBox
          label="Search name or SKU"
          value={search}
          onChange={(v) => {
            setSearch(v);
            reset();
          }}
        />
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            reset();
          }}
          className={`${inputClass} sm:w-60`}
        >
          <option value="">All categories</option>
          {pickableCategories(state.categories).map((c) => (
            <option key={c.id} value={c.id}>
              {c.path}
            </option>
          ))}
        </select>
        <Button className="sm:ml-auto" disabled={filtered.length === 0 || downloading} onClick={() => void exportCsv()}>
          <Download size={16} aria-hidden /> {downloading ? "Downloading…" : "Download list"}
        </Button>
      </div>

      {tab !== "trash" && filtered.length > 0 ? (
        <div
          className={`flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 border-b border-brand-line px-5 py-2 ${picked.length > 0 ? "sticky top-16 z-10 bg-brand-tint lg:top-0" : ""}`}
        >
          <label className="flex min-h-10 items-center gap-3">
            <input
              type="checkbox"
              checked={pagePicked}
              onChange={() =>
                setSelected((prev) =>
                  pagePicked ? prev.filter((id) => !pageIds.includes(id)) : [...new Set([...prev, ...pageIds])],
                )
              }
              className="size-[18px]"
            />
            <span className="pt-0.5">{picked.length > 0 ? `${picked.length} selected` : "Select all on this page"}</span>
          </label>
          {picked.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {COLLECTION_BUTTONS.map(({ key }) => {
                const allIn = picked.every((p) => collections.isIn(p, key));
                return (
                  <Button key={key} onClick={() => collections.change(picked, key, !allIn, () => setSelected([]))}>
                    {allIn ? "Remove from" : "Add to"} {key === "outlet" ? "Outlet" : "Best Sellers"}
                  </Button>
                );
              })}
              <Button variant="plain" onClick={() => setSelected([])}>
                Clear
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="@container">
      {filtered.length > 0 && tab !== "trash" ? (
        <div
          aria-hidden
          className={`hidden border-b border-brand-line px-5 py-2.5 text-sm font-bold text-brand-grey @min-[860px]:grid ${ROW_COLUMNS}`}
        >
          <span className="w-[18px]" />
          <span>Product</span>
          <span>RRP</span>
          <span>Stock</span>
          <span>Show in</span>
        </div>
      ) : null}
      <ul className="divide-y divide-brand-line">
        {pager.pageItems.map((p) => {
          const stock = getStockMeta(p);
          return (
            <li
              key={p.id}
              className={`grid grid-cols-[18px_auto_minmax(0,1fr)_auto] items-center gap-y-3 px-5 py-4 hover:bg-brand-page ${ROW_COLUMNS}`}
            >
              {p.status === "trash" ? (
                <span className="w-0" />
              ) : (
                <input
                  type="checkbox"
                  aria-label={`Select ${p.name}`}
                  checked={selected.includes(p.id)}
                  onChange={() =>
                    setSelected((prev) => (prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]))
                  }
                  className="size-[18px]"
                />
              )}
              <div className="col-start-2 col-end-5 flex min-w-0 items-center gap-4 @min-[560px]:col-end-4 @min-[860px]:col-auto">
                {p.image ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={p.image} alt="" loading="lazy" className="size-14 shrink-0 rounded-sm bg-brand-page object-contain" />
                ) : (
                  <span className="grid size-14 shrink-0 place-items-center rounded-sm bg-brand-cream text-center text-xs text-brand-grey">
                    No photo
                  </span>
                )}
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onEditProduct(p)}
                    className="text-left leading-snug font-bold text-brand-primary-dark underline-offset-4 hover:underline"
                  >
                    {p.name}
                  </button>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-brand-grey">
                    <span>{p.sku || "No SKU"}</span>
                    {p.status === "draft" ? <Badge>Draft</Badge> : null}
                    {stock.key === "low" || stock.key === "out" ? <Badge tone={stock.tone}>{stock.label}</Badge> : null}
                  </div>
                </div>
              </div>
              <span className="col-start-2 row-start-2 font-bold tabular-nums @min-[560px]:col-start-4 @min-[560px]:row-start-1 @min-[560px]:justify-self-end @min-[860px]:col-auto @min-[860px]:row-auto @min-[860px]:justify-self-start">{formatGBP(p.price)}</span>
              {p.status === "trash" ? (
                <div className="col-start-2 col-end-5 row-start-3 flex gap-2 justify-self-end @min-[560px]:row-start-2 @min-[860px]:col-start-4 @min-[860px]:col-end-7 @min-[860px]:row-auto">
                  <Button onClick={() => restore(p)}>
                    <RotateCcw size={16} aria-hidden /> Restore
                  </Button>
                  <Button variant="danger" onClick={() => deleteForever(p)}>
                    Delete for good
                  </Button>
                </div>
              ) : (
                <>
                  <div className="col-start-2 col-end-5 row-start-2 flex items-center gap-2 justify-self-end @min-[560px]:col-end-3 @min-[560px]:justify-self-start @min-[860px]:col-auto @min-[860px]:row-auto">
                    <span className="text-sm text-brand-grey @min-[860px]:sr-only">Stock</span>
                    <StockInput product={p} />
                  </div>
                  <div className="col-start-2 col-end-4 row-start-3 flex gap-2 @min-[560px]:col-start-3 @min-[560px]:row-start-2 @min-[560px]:justify-self-end @min-[860px]:col-auto @min-[860px]:row-auto @min-[860px]:justify-self-start">
                    {COLLECTION_BUTTONS.map(({ key, label, on }) => {
                      const active = collections.isIn(p, key);
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={active}
                          title={active ? `Remove from ${label}` : `Add to ${label}`}
                          onClick={() => collections.change([p], key, !active)}
                          className={`min-h-10 rounded-sm border px-3 pt-0.5 text-[15px] whitespace-nowrap transition-colors ${
                            active
                              ? `font-bold ${on}`
                              : "border-dashed border-brand-field text-brand-grey hover:border-brand-primary hover:text-brand-primary-dark"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="col-start-2 col-end-5 row-start-4 flex gap-2 justify-self-start @min-[560px]:col-start-4 @min-[560px]:row-start-2 @min-[560px]:justify-self-end @min-[860px]:col-auto @min-[860px]:row-auto">
                    <Button
                      className="@min-[860px]:px-2.5 @min-[1040px]:px-4"
                      title="Duplicate"
                      onClick={() => duplicate(p, onEditProduct)}
                    >
                      <Copy size={16} aria-hidden />
                      <span className="@min-[860px]:sr-only @min-[1040px]:not-sr-only">Duplicate</span>
                    </Button>
                    <Button onClick={() => onEditProduct(p)}>Edit</Button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
      </div>

      {filtered.length === 0 ? (
        <Empty>
          {words.length > 0 || category ? "No products match your search." : "No products here."}
        </Empty>
      ) : null}
      <Pagination pager={pager} noun="products" />
    </Card>
  );
}
