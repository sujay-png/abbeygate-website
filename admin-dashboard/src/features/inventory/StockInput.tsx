"use client";

import React, { useState } from "react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { api, messageOf } from "@/lib/api-client";
import type { Product } from "@/types/admin";

/** Type a number and press Enter or Save. Nothing is sent until then. */
export function StockInput({ product }: { product: Product }) {
  const { putProduct, notify } = useAdminStore();
  const saved = product.stockQty === null ? "" : String(product.stockQty);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const value = draft ?? saved;
  const changed = value !== saved && /^\d+$/.test(value);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changed) return;
    setBusy(true);
    try {
      putProduct(await api<Product>(`/api/products/${product.id}`, "PUT", { stockQty: Number(value) }));
      setDraft(null);
      notify(`Stock set to ${Number(value)}.`);
    } catch (err) {
      notify(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void save(e)} className="flex items-center gap-2">
      <input
        type="text"
        inputMode="numeric"
        aria-label={`Stock for ${product.name}`}
        placeholder="Not set"
        value={value}
        disabled={busy}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 7))}
        onKeyDown={(e) => {
          if (e.key === "Escape") setDraft(null);
        }}
        className="h-10 w-20 rounded-sm border border-brand-field bg-white px-2 text-center text-[15px] tabular-nums placeholder:text-sm placeholder:text-brand-grey focus:border-brand-primary"
      />
      {changed ? (
        <button
          type="submit"
          disabled={busy}
          className="h-10 rounded-sm bg-brand-primary px-3 text-[15px] font-bold text-white hover:bg-brand-primary-dark disabled:opacity-60"
        >
          {busy ? "…" : "Save"}
        </button>
      ) : null}
    </form>
  );
}
