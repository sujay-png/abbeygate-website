"use client";

import { useAdminStore } from "@/context/AdminStoreContext";
import { api } from "@/lib/api-client";
import { COLLECTIONS, type CollectionKey } from "@/lib/collections";
import type { Product } from "@/types/admin";

const BATCH = 20;

/** Reads and changes which products are in Outlet and Best Sellers. */
export function useCollections() {
  const { state, setState, notify, confirmAction } = useAdminStore();

  const idOf = (key: CollectionKey) => state.categories.find((c) => c.slug === COLLECTIONS[key].slug)?.id;
  const isIn = (product: Pick<Product, "categoryIds">, key: CollectionKey) => {
    const id = idOf(key);
    return id !== undefined && product.categoryIds.includes(id);
  };

  const save = async (products: Product[], key: CollectionKey, on: boolean) => {
    let failed = 0;
    for (let i = 0; i < products.length; i += BATCH) {
      const res = await api<{ products: Array<{ id: number; categoryIds: number[] }>; failed: number }>(
        "/api/products/collections",
        "POST",
        { ids: products.slice(i, i + BATCH).map((p) => p.id), collection: key, on },
      );
      failed += res.failed;
      const saved = new Map(res.products.map((p) => [p.id, p.categoryIds]));
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) => (saved.has(p.id) ? { ...p, categoryIds: saved.get(p.id)! } : p)),
      }));
    }
    if (failed > 0) throw new Error(`${failed} of ${products.length} could not be updated. Please try again.`);
    const what = products.length === 1 ? "Product" : `${products.length} products`;
    notify(`${what} ${on ? "added to" : "removed from"} ${COLLECTIONS[key].label}.`);
  };

  /** Outlet changes the selling price, so it always asks first. */
  const change = (all: Product[], key: CollectionKey, on: boolean, onDone?: () => void) => {
    const products = all.filter((p) => isIn(p, key) !== on);
    const { label } = COLLECTIONS[key];
    if (products.length === 0) {
      notify(`Nothing to change. ${on ? "Already in" : "Not in"} ${label}.`);
      return;
    }
    const what = products.length === 1 ? `“${products[0].name}”` : `${products.length} products`;
    const hidden = products.filter((p) => p.status !== "publish").length;
    confirmAction({
      title: `${on ? "Add to" : "Remove from"} ${label}?`,
      message:
        key === "outlet"
          ? on
            ? `${what} will appear in Outlet at 50% off the product price straight away.`
            : `${what} will leave Outlet and go back to the full price straight away.`
          : on
            ? `${what} will appear on the Best Sellers page.`
            : `${what} will no longer appear on the Best Sellers page.`,
      confirmLabel: on ? `Add to ${label}` : `Remove from ${label}`,
      onConfirm: async () => {
        await save(products, key, on);
        onDone?.();
        if (on && hidden > 0) {
          notify(`Added to ${label}. ${hidden} will only show once published.`);
        }
      },
    });
  };

  return { idOf, isIn, change };
}
