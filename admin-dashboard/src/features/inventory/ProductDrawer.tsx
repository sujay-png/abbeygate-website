"use client";

import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { getStockMeta } from "@/data/seed";
import { Badge } from "@/components/ui/Primitives";
import type { Product } from "@/types/admin";

function readImage(file: File | undefined, cb: (dataUrl: string) => void) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => cb(String(r.result || ""));
  r.readAsDataURL(file);
}

type DrawerValues = Pick<
  Product,
  "name" | "sku" | "price" | "stockQty" | "lowStockAt" | "category" | "brand" | "attributes" | "status" | "description"
> & { categoryId?: number; brandId?: number };

/** Send only edited fields, so saving never rewrites values the drawer shows in simplified form. */
function changedOnly(before: Product, after: DrawerValues, wcAttributes: unknown[]) {
  const body: Record<string, unknown> = { status: after.status };
  for (const key of ["name", "sku", "price", "lowStockAt", "description"] as const) {
    if (after[key] !== before[key]) body[key] = after[key];
  }
  if (after.stockQty !== null && after.stockQty !== before.stockQty) body.stockQty = after.stockQty;
  if (after.category !== before.category) body.categoryId = after.categoryId;
  if (after.brand !== before.brand) body.brandId = after.brandId;
  if (JSON.stringify(after.attributes) !== JSON.stringify(before.attributes)) body.wcAttributes = wcAttributes;
  return body;
}

export function ProductDrawer({
  open,
  product,
  onClose,
}: {
  open: boolean;
  product: Product | null; // null = creating a new product
  onClose: () => void;
}) {
  const { state, setState, isLive, notify, confirmAction } = useAdminStore();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [sku, setSku] = useState("");
  const [stockQty, setStockQty] = useState("25");
  const [lowStockAt, setLowStockAt] = useState("10");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [tags, setTags] = useState("");
  const [attributes, setAttributes] = useState<Record<string, string[]>>({});
  const [photo, setPhoto] = useState("");

  useEffect(() => {
    if (!open) return;
    if (product) {
      setName(product.name);
      setDescription(product.description || "");
      setPrice(String(product.price));
      setSku(product.sku || "");
      setStockQty(product.stockQty === null ? "" : String(product.stockQty));
      setLowStockAt(String(product.lowStockAt ?? 10));
      setCategory(product.category || "");
      setBrand(product.brand || "");
      setTags((product.tags || []).join(", "));
      setAttributes(JSON.parse(JSON.stringify(product.attributes || {})));
      setPhoto(product.image || "");
    } else {
      setName("");
      setDescription("");
      setPrice("");
      setSku("");
      setStockQty("25");
      setLowStockAt("10");
      setCategory(state.categories[0]?.name || "");
      setBrand("");
      setTags("");
      setAttributes({});
      setPhoto("");
    }
  }, [open, product, state.categories]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const stockHint = getStockMeta({
    stockQty: stockQty === "" ? null : Number(stockQty),
    lowStockAt: Number(lowStockAt || 10),
  });

  const toggleAttrChip = (group: string, term: string) => {
    setAttributes((prev) => {
      const list = prev[group] || [];
      return {
        ...prev,
        [group]: list.includes(term)
          ? list.filter((x) => x !== term)
          : [...list, term],
      };
    });
  };

  const handleSave = (nextStatus: "publish" | "draft") => {
    const cleanName = name.trim();
    const numPrice = Number(price);
    if (!cleanName || price === "" || !Number.isFinite(numPrice)) {
      notify("Enter product name and price.");
      return;
    }

    const catObj = state.categories.find((c) => c.name === category);
    const brandObj = state.brands.find((b) => b.name === brand);
    const snap = {
      editId: product?.id ?? null,
      name: cleanName,
      sku: sku.trim(),
      price: numPrice,
      stockQty: stockQty === "" ? null : Math.max(0, Number(stockQty)),
      lowStockAt: Math.max(0, Number(lowStockAt || 10)),
      category,
      categoryId: catObj ? Number(catObj.id) || undefined : undefined,
      brand,
      brandId: brandObj ? Number(brandObj.id) || undefined : undefined,
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      attributes,
      status: nextStatus,
      description: description.trim(),
      image: photo,
    };

    confirmAction({
      title: snap.editId
        ? "Save Product Changes?"
        : nextStatus === "publish"
          ? "Publish Product?"
          : "Save as Draft?",
      message: `Are you sure you want to ${snap.editId ? "update" : nextStatus === "publish" ? "publish" : "save as draft"} "${snap.name}"?`,
      confirmLabel: nextStatus === "publish" ? "Publish" : "Save Draft",
      onConfirm: async () => {
        let savedId =
          snap.editId ?? Math.max(6700, ...state.products.map((x) => x.id)) + 1;
        if (isLive) {
          const endpoint = snap.editId
            ? `/api/products/${snap.editId}`
            : "/api/products";
          const wcAttributes = Object.entries(snap.attributes)
            .filter(([, opts]) => opts.length > 0)
            .map(([n, options]) => ({
              // Without the ID, WooCommerce creates a separate attribute that the shop filters ignore.
              id: Number(state.attributes.find((a) => a.name === n)?.id) || undefined,
              name: n,
              options,
              visible: true,
              variation: false,
            }));
          const res = await fetch(endpoint, {
            method: snap.editId ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(product ? changedOnly(product, snap, wcAttributes) : { ...snap, wcAttributes }),
          });
          if (!res.ok) throw new Error("Failed to save product in WordPress.");
          const json = (await res.json()) as { id?: number };
          if (json.id) savedId = json.id;
        }

        const item: Product = {
          id: savedId,
          name: snap.name,
          sku: snap.sku,
          price: snap.price,
          stockQty: snap.stockQty,
          lowStockAt: snap.lowStockAt,
          category: snap.category,
          brand: snap.brand,
          tags: snap.tags,
          attributes: snap.attributes,
          status: snap.status,
          description: snap.description,
          image: snap.image,
        };
        setState((prev) => ({
          ...prev,
          products: snap.editId
            ? prev.products.map((p) => (p.id === snap.editId ? item : p))
            : [item, ...prev.products],
        }));
        notify(nextStatus === "publish" ? "Product published." : "Saved as Draft.");
        onClose();
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close edit drawer"
        onClick={onClose}
        className="fixed inset-0 bg-brand-body/45"
      />

      {/* Right Slide-Over Edit Sidebar */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={product ? "Edit Product" : "Add Product"}
        className="relative z-10 flex h-full w-full max-w-[460px] flex-col bg-white shadow-[-8px_0_32px_rgba(37,23,41,0.18)]"
      >
        <div className="flex items-center justify-between border-b border-brand-primary-dark/14 bg-brand-primary-dark px-5 py-4 text-brand-cream">
          <h2 className="text-base font-bold">
            {product ? `Edit Product #${product.id}` : "Add Product"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-brand-cream hover:bg-white/10"
            aria-label="Close drawer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-5">
          <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
            Product Name *
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Richmond Quarto 2027 Desk Diary, Green"
              className="h-10 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Price (£) *
              <input
                type="number"
                step="0.01"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="15.21"
                className="h-10 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              SKU
              <input
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="FG-GN-082"
                className="h-10 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
          </div>

          <div className="grid grid-cols-3 items-end gap-2.5">
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Stock Qty
              <input
                type="number"
                min="0"
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Low Alert
              <input
                type="number"
                min="0"
                value={lowStockAt}
                onChange={(e) => setLowStockAt(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
            <div className="flex h-9 items-center">
              <Badge tone={stockHint.tone}>{stockHint.label}</Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 bg-white px-2.5 text-sm font-normal outline-none focus:border-brand-accent"
              >
                <option value="">— Select —</option>
                {state.categories.map((c) => (
                  <option key={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Brand
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 bg-white px-2.5 text-sm font-normal outline-none focus:border-brand-accent"
              >
                <option value="">— None —</option>
                {state.brands.map((b) => (
                  <option key={b.id}>{b.name}</option>
                ))}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
            Tags (comma separated)
            <input
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="2027, Corporate"
              className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
            />
          </label>

          {state.attributes.length > 0 ? (
            <div className="rounded-[10px] border border-brand-primary-dark/12 bg-brand-cream/45 p-3.5">
              <div className="mb-2 text-xs font-bold text-brand-primary-dark">
                Attributes &amp; Options
              </div>
              <div className="flex flex-col gap-2.5">
                {state.attributes.map((a) => {
                  const picked = new Set(attributes[a.name] || []);
                  return (
                    <div key={a.id}>
                      <div className="mb-1 text-[11.5px] font-bold text-brand-grey">
                        {a.name}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {a.terms.map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => toggleAttrChip(a.name, term)}
                            className={`rounded-[8px] border px-2.5 py-1 text-xs transition ${
                              picked.has(term)
                                ? "border-brand-primary bg-brand-primary font-bold text-white"
                                : "border-brand-primary-dark/15 bg-white text-brand-primary-dark hover:border-brand-primary"
                            }`}
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
            Description
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="rounded-[8px] border border-brand-primary-dark/20 p-2.5 text-sm font-normal outline-none focus:border-brand-accent"
            />
          </label>

          <div>
            <div className="mb-1 text-xs font-bold text-brand-primary-dark">Photo</div>
            <label className="block cursor-pointer">
              <div className="grid h-32 place-items-center overflow-hidden rounded-[8px] border-2 border-dashed border-brand-primary-dark/20 bg-brand-cream text-xs font-bold text-brand-primary">
                {photo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={photo} alt="" className="h-full w-full object-cover" />
                ) : (
                  "Click to upload photo"
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => readImage(e.target.files?.[0], setPhoto)}
              />
            </label>
            {photo ? (
              <button
                type="button"
                onClick={() => setPhoto("")}
                className="mt-1.5 text-xs text-brand-primary underline"
              >
                Remove photo
              </button>
            ) : null}
          </div>
        </div>

        {/* Sticky Drawer Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-brand-primary-dark/14 bg-[#fbf8f1] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-[8px] border border-brand-primary-dark/20 bg-white px-3.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-cream"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => handleSave("draft")}
            className="h-9 rounded-[8px] border border-brand-primary-dark/20 bg-white px-3.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
          >
            Save Draft
          </button>
          <button
            type="button"
            onClick={() => handleSave("publish")}
            className="h-9 rounded-[8px] bg-brand-gold px-4 text-xs font-bold text-brand-primary-dark hover:bg-[#c19f3e]"
          >
            Publish
          </button>
        </div>
      </aside>
    </div>
  );
}
