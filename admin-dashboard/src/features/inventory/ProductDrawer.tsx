"use client";

import React, { useEffect, useState } from "react";
import { Button, Dialog, ErrorText, Field, inputClass } from "@/components/ui";
import { PhotosField, toPhotoItems, uploadPhotos, type PhotoItem } from "@/components/ui/PhotosField";
import { SeoFields } from "@/components/ui/SeoFields";
import { useAdminStore } from "@/context/AdminStoreContext";
import { useCollections } from "@/features/inventory/useCollections";
import { useProductActions } from "@/features/inventory/useProductActions";
import { api, messageOf } from "@/lib/api-client";
import { pickableCategories } from "@/lib/categories";
import { DEFAULT_LOW_STOCK } from "@/lib/format";
import type { ProductInput } from "@/lib/product-payload";
import type { Product } from "@/types/admin";

type Seo = { seoTitle: string; seoDescription: string };
const NO_SEO: Seo = { seoTitle: "", seoDescription: "" };

const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x) => b.includes(x));

export function ProductDrawer({
  product,
  onClose,
  onOpen,
}: {
  /** null adds a new product. */
  product: Product | null;
  onClose: () => void;
  onOpen: (product: Product) => void;
}) {
  const { state, setState, putProduct, notify, confirmAction } = useAdminStore();
  const { idOf } = useCollections();
  const { duplicate } = useProductActions();
  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [price, setPrice] = useState(product ? product.price.toFixed(2) : "");
  const [stock, setStock] = useState(product?.stockQty == null ? "" : String(product.stockQty));
  const [low, setLow] = useState(String(product?.lowStockAt ?? DEFAULT_LOW_STOCK));
  const [description, setDescription] = useState(product?.description ?? "");
  const [categoryIds, setCategoryIds] = useState<number[]>(product?.categoryIds ?? []);
  const [attributes, setAttributes] = useState<Record<string, string[]>>(product?.attributes ?? {});
  const [photos, setPhotos] = useState<PhotoItem[]>(() => toPhotoItems(product?.photos ?? []));
  /** What is saved now. Null until it has loaded, so that saving never blanks it. */
  const [savedSeo, setSavedSeo] = useState<Seo | null>(product ? null : NO_SEO);
  const [seo, setSeo] = useState<Seo>(NO_SEO);
  const [seoFailed, setSeoFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const productId = product?.id;
  useEffect(() => {
    if (!productId) return;
    let open = true;
    api<Seo>(`/api/products/${productId}`)
      .then((loaded) => {
        if (!open) return;
        setSavedSeo(loaded);
        setSeo(loaded);
      })
      .catch(() => {
        if (open) setSeoFailed(true);
      });
    return () => {
      open = false;
    };
  }, [productId]);

  const isLive = product?.status === "publish";
  const outletId = idOf("outlet");
  const bestId = idOf("bestSellers");

  const toggleCategory = (id: number) =>
    setCategoryIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const toggleOption = (group: string, term: string) =>
    setAttributes((prev) => {
      const list = prev[group] || [];
      return { ...prev, [group]: list.includes(term) ? list.filter((x) => x !== term) : [...list, term] };
    });

  /** Only what was edited, so saving never rewrites anything else on the product. */
  const changes = (status: "publish" | "draft"): ProductInput => {
    const out: ProductInput = {};
    if (!product || status !== product.status) out.status = status;
    if (name.trim() !== product?.name) out.name = name.trim();
    if (sku.trim() !== (product?.sku ?? "")) out.sku = sku.trim();
    if (price.trim() !== product?.price.toFixed(2)) out.price = Number(price);
    if (stock !== "" && Number(stock) !== product?.stockQty) out.stockQty = Number(stock);
    if (low !== "" && Number(low) !== (product?.lowStockAt ?? DEFAULT_LOW_STOCK)) out.lowStockAt = Number(low);
    if (description.trim() !== (product?.description ?? "")) out.description = description.trim();
    if (!same(categoryIds, product?.categoryIds ?? [])) out.categoryIds = categoryIds;
    const edited = state.attributes.filter(
      (a) => !same(attributes[a.name] || [], product?.attributes[a.name] || []),
    );
    if (edited.length > 0) {
      out.attributes = edited.map((a) => ({ id: a.id, name: a.name, options: attributes[a.name] || [] }));
    }
    return out;
  };

  const save = async (status: "publish" | "draft") => {
    setError("");
    if (!name.trim()) return setError("Enter a product name.");
    if (!/^\d+(\.\d{1,2})?$/.test(price.trim())) return setError("Enter the price as a number, such as 12.50.");
    setBusy(true);
    try {
      const body = changes(status);
      if (savedSeo && seo.seoTitle.trim() !== savedSeo.seoTitle) body.seoTitle = seo.seoTitle.trim();
      if (savedSeo && seo.seoDescription.trim() !== savedSeo.seoDescription) {
        body.seoDescription = seo.seoDescription.trim();
      }
      const before = product?.photos ?? [];
      if (photos.length !== before.length || photos.some((p, i) => p.id !== before[i].id)) {
        body.photoIds = await uploadPhotos(photos, name, (key, id) =>
          setPhotos((prev) => prev.map((p) => (p.key === key ? { ...p, id } : p))),
        );
      }
      if (Object.keys(body).length > 0) {
        putProduct(
          product
            ? await api<Product>(`/api/products/${product.id}`, "PUT", body)
            : await api<Product>("/api/products", "POST", body),
        );
      }
      notify(status === "publish" ? (isLive ? "Changes saved." : "Product is now live.") : "Draft saved.");
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  const hide = (p: Product) =>
    confirmAction({
      title: "Hide from the website?",
      message: `Customers will no longer see “${p.name}”. It moves to Drafts and you can publish it again at any time.`,
      confirmLabel: "Hide product",
      onConfirm: async () => {
        putProduct(await api<Product>(`/api/products/${p.id}`, "PUT", { status: "draft" }));
        notify("Product hidden. It is in Drafts.");
        onClose();
      },
    });

  const bin = (p: Product) =>
    confirmAction({
      title: "Move to the Bin?",
      message: `“${p.name}” will be removed from the website. You can restore it from the Bin.`,
      confirmLabel: "Move to Bin",
      danger: true,
      onConfirm: async () => {
        await api(`/api/products/${p.id}`, "DELETE");
        setState((prev) => ({
          ...prev,
          products: prev.products.map((x) => (x.id === p.id ? { ...x, status: "trash" } : x)),
        }));
        notify("Moved to the Bin.");
        onClose();
      },
    });

  const switches = [
    { id: outletId, label: "Outlet", text: "Sells at 50% off the product price" },
    { id: bestId, label: "Best Seller", text: "Shows on the Best Sellers page" },
  ];

  return (
    <Dialog
      side
      title={product ? "Edit product" : "Add product"}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <div className="mr-auto w-full empty:hidden sm:w-auto">
            <ErrorText>{error}</ErrorText>
          </div>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          {!isLive ? (
            <Button disabled={busy} onClick={() => void save("draft")}>
              Save draft
            </Button>
          ) : null}
          <Button variant="primary" disabled={busy} onClick={() => void save("publish")}>
            {busy ? "Saving…" : isLive ? "Save changes" : "Publish"}
          </Button>
        </>
      }
    >
      <Field label="Product name">
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="RRP (£, inc VAT)" hint={product ? "Quantity prices are updated by importing your price list." : undefined}>
          <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} className={inputClass} />
        </Field>
        <Field label="SKU">
          <input value={sku} onChange={(e) => setSku(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Stock" hint={product && product.stockQty !== null ? undefined : "Leave blank to sell without a stock limit."}>
          <input
            inputMode="numeric"
            value={stock}
            onChange={(e) => setStock(e.target.value.replace(/\D/g, ""))}
            className={inputClass}
          />
        </Field>
        <Field label="Low stock at" hint="Shows as low at this number or below.">
          <input
            inputMode="numeric"
            value={low}
            onChange={(e) => setLow(e.target.value.replace(/\D/g, ""))}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {switches.map(({ id, label, text }) =>
          id === undefined ? null : (
            <label
              key={label}
              className={`flex cursor-pointer items-start gap-3 rounded-sm border p-4 ${
                categoryIds.includes(id) ? "border-brand-primary bg-brand-tint" : "border-brand-line"
              }`}
            >
              <input
                type="checkbox"
                checked={categoryIds.includes(id)}
                onChange={() => toggleCategory(id)}
                className="mt-0.5 size-[18px]"
              />
              <span>
                <strong className="block leading-tight text-brand-primary-dark">{label}</strong>
                <span className="text-sm text-brand-grey">{text}</span>
              </span>
            </label>
          ),
        )}
      </div>

      {state.canEditMedia ? (
        <PhotosField items={photos} onChange={setPhotos} onError={setError} />
      ) : null}

      <Field
        label="Short description"
        hint={product?.descriptionLocked ? "This text has special formatting, so it can only be changed by import." : undefined}
      >
        <textarea
          rows={5}
          value={description}
          readOnly={product?.descriptionLocked}
          onChange={(e) => setDescription(e.target.value)}
          className={`${inputClass} py-2.5 read-only:bg-brand-page`}
        />
      </Field>

      <fieldset>
        <legend className="mb-1.5 text-[15px] font-bold text-brand-primary-dark">Categories</legend>
        <div className="max-h-60 overflow-y-auto rounded-sm border border-brand-field px-3 py-1.5">
          {pickableCategories(state.categories).map((c) => (
            <label key={c.id} className="flex min-h-9 items-center gap-3" style={{ paddingLeft: c.depth * 26 }}>
              <input
                type="checkbox"
                checked={categoryIds.includes(c.id)}
                onChange={() => toggleCategory(c.id)}
                className="size-[18px]"
              />
              <span className="pt-0.5">{c.name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {state.attributes.map((a) => {
        const chosen = attributes[a.name] || [];
        return (
          <details key={a.id} className="rounded-sm border border-brand-line">
            <summary className="min-h-11 px-4 py-2.5">
              <strong className="text-brand-primary-dark">{a.name}</strong>
              <span className="ml-2 text-brand-grey">{chosen.join(", ") || "None chosen"}</span>
            </summary>
            <div className="grid grid-cols-2 gap-x-4 border-t border-brand-line px-4 py-2 sm:grid-cols-3">
              {a.terms.map((term) => (
                <label key={term} className="flex min-h-9 items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={chosen.includes(term)}
                    onChange={() => toggleOption(a.name, term)}
                    className="size-[18px] shrink-0"
                  />
                  <span className="pt-0.5 leading-tight">{term}</span>
                </label>
              ))}
            </div>
          </details>
        );
      })}

      <SeoFields
        title={seo.seoTitle}
        description={seo.seoDescription}
        state={seoFailed ? "failed" : savedSeo ? "ready" : "loading"}
        onChange={(title, description) => setSeo({ seoTitle: title, seoDescription: description })}
      />

      {product ? (
        <div className="flex flex-wrap gap-3 border-t border-brand-line pt-5">
          <Button disabled={busy} onClick={() => duplicate(product, onOpen)}>
            Duplicate
          </Button>
          {isLive ? (
            <Button disabled={busy} onClick={() => hide(product)}>
              Hide from website
            </Button>
          ) : null}
          <Button variant="danger" disabled={busy} onClick={() => bin(product)}>
            Move to Bin
          </Button>
        </div>
      ) : null}
    </Dialog>
  );
}
