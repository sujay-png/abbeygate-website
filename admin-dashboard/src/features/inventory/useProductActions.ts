"use client";

import { useAdminStore } from "@/context/AdminStoreContext";
import { api } from "@/lib/api-client";
import type { Product } from "@/types/admin";

/** Actions offered both in the product list and in the editor. Each asks first. */
export function useProductActions() {
  const { setState, putProduct, notify, confirmAction } = useAdminStore();

  const duplicate = (p: Product, onCopied: (copy: Product) => void) =>
    confirmAction({
      title: "Duplicate this product?",
      message: `This makes a draft copy of “${p.name}” with the same photos, options and quantity prices. You can then change its name and SKU.`,
      confirmLabel: "Duplicate",
      onConfirm: async () => {
        const copy = await api<Product>(`/api/products/${p.id}/duplicate`, "POST");
        putProduct(copy);
        notify("Copy added to Drafts.");
        onCopied(copy);
      },
    });

  const deleteForever = (p: Product) =>
    confirmAction({
      title: "Delete for good?",
      message: `“${p.name}” will be permanently deleted from WordPress too. This cannot be undone.`,
      confirmLabel: "Delete for good",
      danger: true,
      onConfirm: async () => {
        await api(`/api/products/${p.id}?forever=1`, "DELETE");
        setState((prev) => ({ ...prev, products: prev.products.filter((x) => x.id !== p.id) }));
        notify("Product deleted.");
      },
    });

  return { duplicate, deleteForever };
}
