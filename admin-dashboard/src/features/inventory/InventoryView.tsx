"use client";

import React, { useMemo, useState } from "react";
import {
  Pencil,
  FileText,
  Check,
  Copy,
  Trash2,
  RotateCcw,
  Upload,
  Download,
} from "lucide-react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { formatGBP, getStockMeta, parseCsvLine, slugify } from "@/data/seed";
import { Badge, Card } from "@/components/ui/Primitives";
import type { InventoryTab, OrganiseTab, Product } from "@/types/admin";

type ProdFilter = "all" | "publish" | "draft" | "low" | "out" | "trash";

function readImage(file: File | undefined, cb: (dataUrl: string) => void) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => cb(String(r.result || ""));
  r.readAsDataURL(file);
}

export function InventoryView({
  tab,
  onTabChange,
}: {
  tab: InventoryTab;
  onTabChange: (t: InventoryTab) => void;
}) {
  const { state, setState, isLive, notify, confirmAction } = useAdminStore();

  const [prodFilter, setProdFilter] = useState<ProdFilter>("all");
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");

  const [importOpen, setImportOpen] = useState(false);
  const [importName, setImportName] = useState("");
  const [importRows, setImportRows] = useState<Array<Omit<Product, "id">>>([]);

  const [editId, setEditId] = useState<number | null>(null);
  const [fName, setFName] = useState("");
  const [fDesc, setFDesc] = useState("");
  const [fPrice, setFPrice] = useState("");
  const [fSku, setFSku] = useState("");
  const [fStockQty, setFStockQty] = useState("25");
  const [fLowAt, setFLowAt] = useState("10");
  const [fCategory, setFCategory] = useState(state.categories[0]?.name || "");
  const [fBrand, setFBrand] = useState("");
  const [fTags, setFTags] = useState("");
  const [fAttrs, setFAttrs] = useState<Record<string, string[]>>({});
  const [fPhoto, setFPhoto] = useState("");

  const [orgTab, setOrgTab] = useState<OrganiseTab>("categories");
  const [orgSearch, setOrgSearch] = useState("");
  const [orgEditId, setOrgEditId] = useState<string | null>(null);
  const [orgName, setOrgName] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [orgParent, setOrgParent] = useState("");
  const [orgTerms, setOrgTerms] = useState("");
  const [orgImage, setOrgImage] = useState("");

  const nonTrash = state.products.filter((p) => p.status !== "trash");

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products.filter((p) => {
      if (prodFilter === "all" && p.status === "trash") return false;
      if (prodFilter === "publish" && p.status !== "publish") return false;
      if (prodFilter === "draft" && p.status !== "draft") return false;
      if (prodFilter === "trash" && p.status !== "trash") return false;
      if (prodFilter === "low" && (p.status === "trash" || getStockMeta(p).key !== "low"))
        return false;
      if (prodFilter === "out" && (p.status === "trash" || getStockMeta(p).key !== "out"))
        return false;
      if (catFilter && p.category !== catFilter) return false;
      if (brandFilter && p.brand !== brandFilter) return false;
      if (q && !`${p.name} ${p.sku} ${p.category} ${p.brand}`.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [state.products, prodFilter, search, catFilter, brandFilter]);

  const resetForm = () => {
    setEditId(null);
    setFName("");
    setFDesc("");
    setFPrice("");
    setFSku("");
    setFStockQty("25");
    setFLowAt("10");
    setFCategory(state.categories[0]?.name || "");
    setFBrand("");
    setFTags("");
    setFAttrs({});
    setFPhoto("");
  };

  const openEditProduct = (p: Product) => {
    setEditId(p.id);
    setFName(p.name);
    setFDesc(p.description);
    setFPrice(String(p.price));
    setFSku(p.sku);
    setFStockQty(String(p.stockQty ?? 0));
    setFLowAt(String(p.lowStockAt));
    setFCategory(p.category);
    setFBrand(p.brand);
    setFTags(p.tags.join(", "));
    setFAttrs(JSON.parse(JSON.stringify(p.attributes || {})));
    setFPhoto(p.image);
    onTabChange("form");
  };

  const saveProduct = (status: "publish" | "draft") => {
    const cleanName = fName.trim();
    const numPrice = Number(fPrice);
    if (!cleanName || fPrice === "" || !Number.isFinite(numPrice)) {
      notify("Enter product name and price.");
      return;
    }

    const catObj = state.categories.find((c) => c.name === fCategory);
    const brandObj = state.brands.find((b) => b.name === fBrand);
    const snap = {
      editId,
      name: cleanName,
      sku: fSku.trim(),
      price: numPrice,
      stockQty: Math.max(0, Number(fStockQty || 0)),
      lowStockAt: Math.max(0, Number(fLowAt || 10)),
      category: fCategory,
      categoryId: catObj ? Number(catObj.id) || undefined : undefined,
      brand: fBrand,
      brandId: brandObj ? Number(brandObj.id) || undefined : undefined,
      tags: fTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      attributes: fAttrs,
      status,
      description: fDesc.trim(),
      image: fPhoto,
    };

    confirmAction({
      title: snap.editId ? "Save Product Changes?" : status === "publish" ? "Publish Product?" : "Save as Draft?",
      message: `Are you sure you want to ${snap.editId ? "update" : status === "publish" ? "publish" : "save as draft"} "${snap.name}"?`,
      confirmLabel: status === "publish" ? "Publish" : "Save Draft",
      onConfirm: async () => {
        let savedId = snap.editId ?? Math.max(6700, ...state.products.map((x) => x.id)) + 1;
        if (isLive) {
          const endpoint = snap.editId ? `/api/products/${snap.editId}` : "/api/products";
          const method = snap.editId ? "PUT" : "POST";
          const wcAttributes = Object.entries(snap.attributes)
            .filter(([, opts]) => opts.length > 0)
            .map(([name, options]) => ({ name, options, visible: true, variation: false }));
          const res = await fetch(endpoint, {
            method,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...snap, wcAttributes }),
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
        notify(status === "publish" ? "Product published." : "Saved as Draft.");
        resetForm();
        onTabChange("list");
      },
    });
  };

  const stepStock = (p: Product, delta: number) => {
    const nextQty = Math.max(0, (p.stockQty ?? 0) + delta);
    if (nextQty === p.stockQty) return;
    confirmAction({
      title: "Update Stock?",
      message: `Change stock for "${p.name}" from ${p.stockQty} to ${nextQty}?`,
      confirmLabel: "Update Stock",
      onConfirm: async () => {
        if (isLive) {
          const res = await fetch(`/api/products/${p.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ stockQty: nextQty }),
          });
          if (!res.ok) throw new Error("Failed to update stock.");
        }
        setState((prev) => ({
          ...prev,
          products: prev.products.map((x) =>
            x.id === p.id ? { ...x, stockQty: nextQty } : x,
          ),
        }));
        notify(`Stock updated to ${nextQty}.`);
      },
    });
  };

  const toggleAttrChip = (group: string, term: string) => {
    setFAttrs((prev) => {
      const list = prev[group] || [];
      return {
        ...prev,
        [group]: list.includes(term)
          ? list.filter((x) => x !== term)
          : [...list, term],
      };
    });
  };

  const exportCsv = () => {
    const lines = [
      "Name,SKU,Price,Stock,Category,Brand,Status",
      ...filteredProducts.map((p) =>
        [
          `"${p.name.replace(/"/g, '""')}"`,
          p.sku,
          p.price,
          p.stockQty ?? "",
          `"${p.category}"`,
          `"${p.brand}"`,
          p.status,
        ].join(","),
      ),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = "abbeygate-inventory.csv";
    a.click();
    notify("Exported CSV.");
  };

  const resetOrgForm = (nextTab: OrganiseTab = orgTab) => {
    setOrgTab(nextTab);
    setOrgEditId(null);
    setOrgName("");
    setOrgSlug("");
    setOrgParent("");
    setOrgTerms("");
    setOrgImage("");
  };

  const saveOrgItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = orgName.trim();
    if (!clean) {
      notify("Please enter a name.");
      return;
    }
    const cleanSlug = orgSlug.trim() || slugify(clean);
    const parentObj = state.categories.find((c) => c.name === orgParent);
    const terms = orgTerms
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const singular = labelSingular[orgTab];

    confirmAction({
      title: orgEditId ? `Update ${singular}?` : `Add ${singular}?`,
      message: `Are you sure you want to ${orgEditId ? "update" : "create"} ${singular.toLowerCase()} "${clean}"?`,
      confirmLabel: orgEditId ? "Update" : "Add",
      onConfirm: async () => {
        let savedId = orgEditId || `${orgTab[0]}-${Date.now()}`;
        if (isLive) {
          const endpoint = orgEditId
            ? `/api/taxonomies/${orgTab}/${orgEditId}`
            : `/api/taxonomies/${orgTab}`;
          const res = await fetch(endpoint, {
            method: orgEditId ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: clean,
              slug: cleanSlug,
              parentId: parentObj ? Number(parentObj.id) || undefined : undefined,
              terms,
            }),
          });
          if (!res.ok) throw new Error(`Failed to save ${singular.toLowerCase()}.`);
          const json = (await res.json()) as { id?: number };
          if (json.id) savedId = String(json.id);
        }

        setState((prev) => {
          if (orgTab === "categories") {
            const item = {
              id: savedId,
              name: clean,
              slug: cleanSlug,
              parent: orgParent,
              image: orgImage,
            };
            return {
              ...prev,
              categories: orgEditId
                ? prev.categories.map((x) => (x.id === orgEditId ? item : x))
                : [...prev.categories, item],
            };
          }
          if (orgTab === "brands") {
            const item = { id: savedId, name: clean, slug: cleanSlug, image: orgImage };
            return {
              ...prev,
              brands: orgEditId
                ? prev.brands.map((x) => (x.id === orgEditId ? item : x))
                : [...prev.brands, item],
            };
          }
          if (orgTab === "attributes") {
            const item = { id: savedId, name: clean, slug: cleanSlug, terms };
            return {
              ...prev,
              attributes: orgEditId
                ? prev.attributes.map((x) => (x.id === orgEditId ? item : x))
                : [...prev.attributes, item],
            };
          }
          const item = { id: savedId, name: clean, slug: cleanSlug };
          return {
            ...prev,
            tags: orgEditId
              ? prev.tags.map((x) => (x.id === orgEditId ? item : x))
              : [...prev.tags, item],
          };
        });
        notify(orgEditId ? `${singular} updated.` : `${singular} added.`);
        resetOrgForm();
      },
    });
  };

  const stockHint = getStockMeta({
    stockQty: Number(fStockQty || 0),
    lowStockAt: Number(fLowAt || 10),
  });

  const orgList = state[orgTab].filter(
    (x) =>
      !orgSearch.trim() ||
      x.name.toLowerCase().includes(orgSearch.trim().toLowerCase()) ||
      x.slug.toLowerCase().includes(orgSearch.trim().toLowerCase()),
  );

  const labelSingular: Record<OrganiseTab, string> = {
    categories: "Category",
    brands: "Brand",
    attributes: "Attribute",
    tags: "Tag",
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="inline-flex w-fit flex-wrap gap-1 rounded-[10px] bg-brand-primary-dark/8 p-1">
        {(
          [
            { id: "list", label: "All Products" },
            { id: "form", label: editId ? "Edit Product" : "Add Product" },
            { id: "organise", label: "Categories · Brands · Options" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              if (t.id === "form" && tab !== "form") resetForm();
              onTabChange(t.id);
            }}
            className={`rounded-[8px] px-4 py-2 text-[13.5px] font-bold transition ${
              tab === t.id
                ? "bg-brand-primary text-white"
                : "text-brand-primary-dark hover:bg-white/60"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. ALL PRODUCTS */}
      {tab === "list" ? (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-brand-primary-dark/14 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by status"
                value={prodFilter}
                onChange={(e) => setProdFilter(e.target.value as ProdFilter)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 bg-white px-3 text-sm outline-none focus:border-brand-accent"
              >
                <option value="all">All ({nonTrash.length})</option>
                <option value="publish">
                  Live ({state.products.filter((p) => p.status === "publish").length})
                </option>
                <option value="draft">
                  Drafts ({state.products.filter((p) => p.status === "draft").length})
                </option>
                <option value="low">
                  Low Stock ({nonTrash.filter((p) => getStockMeta(p).key === "low").length})
                </option>
                <option value="out">
                  Out of Stock ({nonTrash.filter((p) => getStockMeta(p).key === "out").length})
                </option>
                <option value="trash">
                  Bin ({state.products.filter((p) => p.status === "trash").length})
                </option>
              </select>

              <select
                aria-label="Filter by category"
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 bg-white px-3 text-sm outline-none focus:border-brand-accent"
              >
                <option value="">All categories</option>
                {state.categories.map((c) => (
                  <option key={c.id}>{c.name}</option>
                ))}
              </select>

              <select
                aria-label="Filter by brand"
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 bg-white px-3 text-sm outline-none focus:border-brand-accent"
              >
                <option value="">All brands</option>
                {state.brands.map((b) => (
                  <option key={b.id}>{b.name}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or SKU..."
                className="h-9 min-w-[180px] rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm outline-none focus:border-brand-accent"
              />
              <button
                type="button"
                onClick={() => {
                  setImportName("");
                  setImportRows([]);
                  setImportOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-brand-primary-dark/20 px-3 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
              >
                <Upload size={14} /> Import
              </button>
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-brand-primary-dark/20 px-3 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
              >
                <Download size={14} /> Export
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-brand-primary-dark/14 bg-[#fbf8f1] text-left text-[11.5px] uppercase tracking-wider text-brand-grey">
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-primary-dark/10">
                {filteredProducts.map((p) => {
                  const st = getStockMeta(p);
                  return (
                    <tr key={p.id} className="hover:bg-brand-tint/35">
                      <td className="px-4 py-3">
                        <div className="flex min-w-[230px] items-center gap-3">
                          <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[8px] border border-brand-primary-dark/14 bg-brand-cream text-xs font-bold text-brand-primary">
                            {p.image ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={p.image}
                                alt={p.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              p.name.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => openEditProduct(p)}
                              className="text-left font-bold text-brand-primary-dark hover:text-brand-primary hover:underline"
                            >
                              {p.name}
                            </button>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-brand-grey">
                              <span>{p.sku || `#${p.id}`}</span>
                              <Badge tone={st.tone}>{st.label}</Badge>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <strong className="text-brand-primary-dark">
                          {p.category || "—"}
                        </strong>
                        {p.brand ? (
                          <div className="text-xs text-brand-grey">{p.brand}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <div className="inline-flex items-center overflow-hidden rounded-[8px] border border-brand-primary-dark/20 bg-white">
                          <button
                            type="button"
                            onClick={() => stepStock(p, -1)}
                            className="h-7 w-7 bg-brand-cream font-bold text-brand-primary-dark hover:bg-brand-soft"
                            aria-label="Decrease stock"
                          >
                            −
                          </button>
                          <span className="min-w-[34px] text-center text-[13px] font-bold">
                            {p.stockQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => stepStock(p, 1)}
                            className="h-7 w-7 bg-brand-cream font-bold text-brand-primary-dark hover:bg-brand-soft"
                            aria-label="Increase stock"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold text-brand-primary-dark">
                        {formatGBP(p.price)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            p.status === "publish"
                              ? "success"
                              : p.status === "trash"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {p.status === "publish"
                            ? "Live"
                            : p.status === "trash"
                              ? "Bin"
                              : "Draft"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {p.status === "trash" ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmAction({
                                    title: "Restore Product?",
                                    message: `Restore "${p.name}" as a Draft?`,
                                    confirmLabel: "Restore",
                                    onConfirm: async () => {
                                      if (isLive) {
                                        const res = await fetch(`/api/products/${p.id}`, {
                                          method: "PUT",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({ status: "draft" }),
                                        });
                                        if (!res.ok) throw new Error("Failed to restore.");
                                      }
                                      setState((prev) => ({
                                        ...prev,
                                        products: prev.products.map((x) =>
                                          x.id === p.id ? { ...x, status: "draft" } : x,
                                        ),
                                      }));
                                      notify("Restored as Draft.");
                                    },
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                              >
                                <RotateCcw size={13} /> Restore
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmAction({
                                    title: "Delete Permanently?",
                                    message: `Permanently delete "${p.name}"? This cannot be undone.`,
                                    confirmLabel: "Delete",
                                    tone: "danger",
                                    onConfirm: async () => {
                                      if (isLive) {
                                        const res = await fetch(
                                          `/api/products/${p.id}?force=true`,
                                          { method: "DELETE" },
                                        );
                                        if (!res.ok) throw new Error("Failed to delete.");
                                      }
                                      setState((prev) => ({
                                        ...prev,
                                        products: prev.products.filter((x) => x.id !== p.id),
                                      }));
                                      notify("Deleted.");
                                    },
                                  })
                                }
                                className="rounded-[8px] border border-[#a42b2b]/25 p-1.5 text-[#a42b2b] hover:bg-[#fcebeb]"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditProduct(p)}
                                className="inline-flex items-center gap-1 rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                              >
                                <Pencil size={13} /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextStatus =
                                    p.status === "publish" ? "draft" : "publish";
                                  confirmAction({
                                    title:
                                      nextStatus === "draft"
                                        ? "Move to Draft?"
                                        : "Publish Product?",
                                    message: `Are you sure you want to ${nextStatus === "draft" ? "move to draft" : "publish"} "${p.name}"?`,
                                    confirmLabel:
                                      nextStatus === "draft" ? "Move to Draft" : "Publish",
                                    onConfirm: async () => {
                                      if (isLive) {
                                        const res = await fetch(`/api/products/${p.id}`, {
                                          method: "PUT",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({ status: nextStatus }),
                                        });
                                        if (!res.ok) throw new Error("Failed to update status.");
                                      }
                                      setState((prev) => ({
                                        ...prev,
                                        products: prev.products.map((x) =>
                                          x.id === p.id ? { ...x, status: nextStatus } : x,
                                        ),
                                      }));
                                      notify(
                                        nextStatus === "publish"
                                          ? "Product published."
                                          : "Moved to Draft.",
                                      );
                                    },
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                              >
                                {p.status === "publish" ? (
                                  <>
                                    <FileText size={13} /> Draft
                                  </>
                                ) : (
                                  <>
                                    <Check size={13} /> Live
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmAction({
                                    title: "Duplicate Product?",
                                    message: `Create a draft copy of "${p.name}"?`,
                                    confirmLabel: "Duplicate",
                                    onConfirm: async () => {
                                      let newId =
                                        Math.max(
                                          6700,
                                          ...state.products.map((x) => x.id),
                                        ) + 1;
                                      const copyName = `${p.name} (Copy)`;
                                      if (isLive) {
                                        const res = await fetch("/api/products", {
                                          method: "POST",
                                          headers: { "Content-Type": "application/json" },
                                          body: JSON.stringify({
                                            name: copyName,
                                            sku: "",
                                            price: p.price,
                                            stockQty: p.stockQty,
                                            lowStockAt: p.lowStockAt,
                                            status: "draft",
                                            description: p.description,
                                          }),
                                        });
                                        if (!res.ok) throw new Error("Failed to duplicate.");
                                        const json = (await res.json()) as { id?: number };
                                        if (json.id) newId = json.id;
                                      }
                                      setState((prev) => ({
                                        ...prev,
                                        products: [
                                          {
                                            ...JSON.parse(JSON.stringify(p)),
                                            id: newId,
                                            name: copyName,
                                            status: "draft",
                                          },
                                          ...prev.products,
                                        ],
                                      }));
                                      notify("Copied as Draft.");
                                    },
                                  })
                                }
                                title="Duplicate"
                                className="rounded-[8px] border border-brand-primary-dark/15 p-1.5 text-brand-primary-dark hover:bg-brand-tint"
                              >
                                <Copy size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmAction({
                                    title: "Move to Bin?",
                                    message: `Are you sure you want to move "${p.name}" to the Bin?`,
                                    confirmLabel: "Move to Bin",
                                    tone: "danger",
                                    onConfirm: async () => {
                                      if (isLive) {
                                        const res = await fetch(`/api/products/${p.id}`, {
                                          method: "DELETE",
                                        });
                                        if (!res.ok) throw new Error("Failed to move to Bin.");
                                      }
                                      setState((prev) => ({
                                        ...prev,
                                        products: prev.products.map((x) =>
                                          x.id === p.id ? { ...x, status: "trash" } : x,
                                        ),
                                      }));
                                      notify("Moved to Bin.");
                                    },
                                  })
                                }
                                title="Move to Bin"
                                className="rounded-[8px] border border-[#a42b2b]/25 p-1.5 text-[#a42b2b] hover:bg-[#fcebeb]"
                              >
                                <Trash2 size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filteredProducts.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-brand-grey">
              No products found.
            </div>
          ) : null}
        </Card>
      ) : null}

      {/* 2. ALL-IN-ONE ADD / EDIT PRODUCT */}
      {tab === "form" ? (
        <div className="grid items-start gap-5 lg:grid-cols-[1.55fr_1fr]">
          <div className="flex flex-col gap-4">
            <Card className="p-5">
              <h2 className="mb-3.5 text-[15px] font-bold text-brand-primary-dark">
                1. Details
              </h2>
              <label className="mb-3 flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Product Name *
                <input
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  placeholder="Richmond Quarto 2027 Desk Diary, Green"
                  className="h-10 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Description
                <textarea
                  rows={3}
                  value={fDesc}
                  onChange={(e) => setFDesc(e.target.value)}
                  className="rounded-[8px] border border-brand-primary-dark/20 p-2.5 text-sm font-normal outline-none focus:border-brand-accent"
                />
              </label>
            </Card>

            <Card className="p-5">
              <h2 className="mb-3.5 text-[15px] font-bold text-brand-primary-dark">
                2. Price &amp; Stock
              </h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Price (£) *
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={fPrice}
                    onChange={(e) => setFPrice(e.target.value)}
                    placeholder="15.21"
                    className="h-10 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  SKU
                  <input
                    value={fSku}
                    onChange={(e) => setFSku(e.target.value)}
                    placeholder="FG-GN-082"
                    className="h-10 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Stock Qty
                  <input
                    type="number"
                    min="0"
                    value={fStockQty}
                    onChange={(e) => setFStockQty(e.target.value)}
                    className="h-10 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
                  />
                </label>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Low-Stock Alert At
                  <input
                    type="number"
                    min="0"
                    value={fLowAt}
                    onChange={(e) => setFLowAt(e.target.value)}
                    className="h-10 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
                  />
                </label>
                <div className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Status
                  <div className="flex h-10 items-center">
                    <Badge tone={stockHint.tone}>{stockHint.label}</Badge>
                  </div>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-[15px] font-bold text-brand-primary-dark">
                  3. Options
                </h2>
                <button
                  type="button"
                  onClick={() => onTabChange("organise")}
                  className="text-xs font-bold text-brand-primary underline"
                >
                  Manage options
                </button>
              </div>
              <div className="flex flex-col gap-3">
                {state.attributes.length === 0 ? (
                  <p className="text-xs text-brand-grey">No attributes found.</p>
                ) : (
                  state.attributes.map((a) => {
                    const picked = new Set(fAttrs[a.name] || []);
                    return (
                      <div key={a.id}>
                        <div className="mb-1.5 text-xs font-bold text-brand-primary-dark">
                          {a.name}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {a.terms.map((term) => (
                            <button
                              key={term}
                              type="button"
                              onClick={() => toggleAttrChip(a.name, term)}
                              className={`rounded-[8px] border px-3 py-1 text-xs transition ${
                                picked.has(term)
                                  ? "border-brand-primary bg-brand-primary font-bold text-white"
                                  : "border-brand-primary-dark/15 bg-brand-cream text-brand-primary-dark hover:border-brand-primary"
                              }`}
                            >
                              {term}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </Card>
          </div>

          <div className="flex flex-col gap-4">
            <Card className="p-5">
              <h2 className="mb-3.5 text-[15px] font-bold text-brand-primary-dark">
                4. Category &amp; Brand
              </h2>
              <label className="mb-3 flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Category
                <select
                  value={fCategory}
                  onChange={(e) => setFCategory(e.target.value)}
                  className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-2.5 text-sm font-normal outline-none focus:border-brand-accent"
                >
                  <option value="">— Select —</option>
                  {state.categories.map((c) => (
                    <option key={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="mb-3 flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Brand
                <select
                  value={fBrand}
                  onChange={(e) => setFBrand(e.target.value)}
                  className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-2.5 text-sm font-normal outline-none focus:border-brand-accent"
                >
                  <option value="">— None —</option>
                  {state.brands.map((b) => (
                    <option key={b.id}>{b.name}</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Tags (comma separated)
                <input
                  value={fTags}
                  onChange={(e) => setFTags(e.target.value)}
                  placeholder="2027, Corporate"
                  className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
                />
              </label>
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 text-[15px] font-bold text-brand-primary-dark">
                5. Photo
              </h2>
              <label className="block cursor-pointer">
                <div className="grid h-36 place-items-center overflow-hidden rounded-[8px] border-2 border-dashed border-brand-primary-dark/20 bg-brand-cream text-xs font-bold text-brand-primary">
                  {fPhoto ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={fPhoto} alt="" className="h-full w-full object-cover" />
                  ) : (
                    "Click to upload photo"
                  )}
                </div>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => readImage(e.target.files?.[0], setFPhoto)}
                />
              </label>
              {fPhoto ? (
                <button
                  type="button"
                  onClick={() => setFPhoto("")}
                  className="mt-2 text-xs text-brand-primary underline"
                >
                  Remove photo
                </button>
              ) : null}
            </Card>

            <Card className="flex flex-col gap-2.5 p-5">
              <button
                type="button"
                onClick={() => saveProduct("publish")}
                className="h-10 rounded-[8px] bg-brand-gold text-sm font-bold text-brand-primary-dark hover:bg-[#c19f3e]"
              >
                Publish
              </button>
              <button
                type="button"
                onClick={() => saveProduct("draft")}
                className="h-10 rounded-[8px] border border-brand-primary-dark/20 text-sm font-bold text-brand-primary-dark hover:bg-brand-tint"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  onTabChange("list");
                }}
                className="text-xs text-brand-grey underline"
              >
                Cancel
              </button>
            </Card>
          </div>
        </div>
      ) : null}

      {/* 3. ORGANISE */}
      {tab === "organise" ? (
        <div className="flex flex-col gap-4">
          <div className="inline-flex w-fit flex-wrap gap-1 rounded-[8px] bg-white p-1 shadow-xs">
            {(["categories", "brands", "attributes", "tags"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => resetOrgForm(t)}
                className={`rounded-[8px] px-3.5 py-1.5 text-[13px] capitalize ${
                  orgTab === t
                    ? "bg-brand-primary font-bold text-white"
                    : "text-brand-grey hover:text-brand-primary-dark"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-[310px_1fr]">
            <Card className="p-5">
              <form onSubmit={saveOrgItem} className="flex flex-col gap-3">
                <h2 className="text-[15px] font-bold text-brand-primary-dark">
                  {orgEditId
                    ? `Edit ${labelSingular[orgTab]}`
                    : `Add ${labelSingular[orgTab]}`}
                </h2>
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Name *
                  <input
                    value={orgName}
                    onChange={(e) => {
                      setOrgName(e.target.value);
                      if (!orgEditId) setOrgSlug(slugify(e.target.value));
                    }}
                    className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Slug
                  <input
                    value={orgSlug}
                    onChange={(e) => setOrgSlug(e.target.value)}
                    className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
                  />
                </label>
                {orgTab === "categories" ? (
                  <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                    Parent
                    <select
                      value={orgParent}
                      onChange={(e) => setOrgParent(e.target.value)}
                      className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-2.5 text-sm font-normal outline-none focus:border-brand-accent"
                    >
                      <option value="">Top level</option>
                      {state.categories.map((c) => (
                        <option key={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                {orgTab === "attributes" ? (
                  <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                    Options (comma separated)
                    <textarea
                      rows={3}
                      value={orgTerms}
                      onChange={(e) => setOrgTerms(e.target.value)}
                      placeholder="Quarto, A5, A4, Pocket"
                      className="rounded-[8px] border border-brand-primary-dark/20 p-2.5 text-sm font-normal outline-none focus:border-brand-accent"
                    />
                  </label>
                ) : null}
                {orgTab === "categories" || orgTab === "brands" ? (
                  <div>
                    <div className="mb-1 text-xs font-bold text-brand-primary-dark">
                      Image
                    </div>
                    <label className="block cursor-pointer">
                      <div className="grid h-24 place-items-center overflow-hidden rounded-[8px] border-2 border-dashed border-brand-primary-dark/20 bg-brand-cream text-xs text-brand-primary">
                        {orgImage ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img src={orgImage} alt="" className="h-full w-full object-cover" />
                        ) : (
                          "Upload image"
                        )}
                      </div>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => readImage(e.target.files?.[0], setOrgImage)}
                      />
                    </label>
                  </div>
                ) : null}
                <div className="mt-1 flex gap-2">
                  <button
                    type="submit"
                    className="h-9 flex-1 rounded-[8px] bg-brand-primary text-sm font-bold text-white hover:bg-brand-primary-dark"
                  >
                    {orgEditId ? "Update" : `Add ${labelSingular[orgTab]}`}
                  </button>
                  {orgEditId ? (
                    <button
                      type="button"
                      onClick={() => resetOrgForm()}
                      className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-xs font-bold text-brand-primary-dark"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-brand-primary-dark/14 px-4 py-3">
                <input
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  placeholder={`Search ${orgTab}...`}
                  className="h-9 min-w-[200px] rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm outline-none focus:border-brand-accent"
                />
                <span className="text-xs text-brand-grey">{orgList.length} items</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-brand-primary-dark/14 bg-[#fbf8f1] text-left text-[11.5px] uppercase tracking-wider text-brand-grey">
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Slug</th>
                      <th className="px-4 py-3">
                        {orgTab === "attributes" ? "Options" : "Details"}
                      </th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-primary-dark/10">
                    {orgList.map((item) => {
                      const terms =
                        "terms" in item && Array.isArray(item.terms)
                          ? (item.terms as string[])
                          : null;
                      const parent =
                        "parent" in item && typeof item.parent === "string"
                          ? item.parent
                          : null;
                      const image =
                        "image" in item && typeof item.image === "string"
                          ? item.image
                          : "";
                      return (
                        <tr key={item.id} className="hover:bg-brand-tint/35">
                          <td className="px-4 py-3 font-bold text-brand-primary-dark">
                            {item.name}
                          </td>
                          <td className="px-4 py-3 text-xs text-brand-grey">{item.slug}</td>
                          <td className="px-4 py-3">
                            {terms ? (
                              <div className="flex flex-wrap gap-1">
                                {terms.map((t) => (
                                  <span
                                    key={t}
                                    className="rounded-[8px] bg-brand-cream px-2 py-0.5 text-[11.5px]"
                                  >
                                    {t}
                                  </span>
                                ))}
                              </div>
                            ) : parent !== null ? (
                              parent || "Top level"
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setOrgEditId(item.id);
                                  setOrgName(item.name);
                                  setOrgSlug(item.slug);
                                  setOrgParent(parent ?? "");
                                  setOrgTerms(terms ? terms.join(", ") : "");
                                  setOrgImage(image);
                                }}
                                className="inline-flex items-center gap-1 rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                              >
                                <Pencil size={13} /> Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  confirmAction({
                                    title: `Delete ${labelSingular[orgTab]}?`,
                                    message: `Permanently delete "${item.name}"?`,
                                    confirmLabel: "Delete",
                                    tone: "danger",
                                    onConfirm: async () => {
                                      if (isLive) {
                                        const res = await fetch(
                                          `/api/taxonomies/${orgTab}/${item.id}`,
                                          { method: "DELETE" },
                                        );
                                        if (!res.ok) throw new Error("Failed to delete.");
                                      }
                                      setState((prev) => ({
                                        ...prev,
                                        [orgTab]: prev[orgTab].filter(
                                          (x) => x.id !== item.id,
                                        ),
                                      }));
                                      notify("Deleted.");
                                    },
                                  })
                                }
                                className="rounded-[8px] border border-[#a42b2b]/25 p-1.5 text-[#a42b2b] hover:bg-[#fcebeb]"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {/* CSV Import Modal */}
      {importOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-brand-body/50 p-4">
          <div className="w-full max-w-md rounded-[10px] border border-brand-primary-dark/15 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-brand-primary-dark">
              Import Products (CSV)
            </h3>
            <p className="mt-1 mb-3 text-xs text-brand-grey">
              Name, SKU, Price, Stock, Category, Brand, Status
            </p>
            <label className="block cursor-pointer">
              <div className="grid h-24 place-items-center rounded-[8px] border-2 border-dashed border-brand-primary-dark/20 bg-brand-cream text-xs font-bold text-brand-primary">
                {importName || "Choose .csv file"}
              </div>
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = () => {
                    const lines = String(r.result || "")
                      .split(/\r?\n/)
                      .map((l) => l.trim())
                      .filter(Boolean);
                    const dataLines =
                      lines.length > 1 && lines[0].toLowerCase().includes("name")
                        ? lines.slice(1)
                        : lines;
                    const parsed: Array<Omit<Product, "id">> = dataLines
                      .map((line) => {
                        const [name, sku, price, stock, category, brand, status] =
                          parseCsvLine(line);
                        if (!name) return null;
                        return {
                          name,
                          sku: sku || "",
                          price: Number(price || 0),
                          stockQty: Number(stock || 0),
                          lowStockAt: 10,
                          category: category || "",
                          brand: brand || "",
                          tags: [],
                          attributes: {},
                          status: (status || "").toLowerCase().includes("pub")
                            ? "publish"
                            : "draft",
                          description: "",
                          image: "",
                        } as Omit<Product, "id">;
                      })
                      .filter((x): x is Omit<Product, "id"> => x !== null);
                    setImportName(f.name);
                    setImportRows(parsed);
                  };
                  r.readAsText(f);
                }}
              />
            </label>
            <p className="mt-2 text-xs text-brand-grey">
              {importRows.length
                ? `Ready to import ${importRows.length} product(s).`
                : "No file selected."}
            </p>
            <div className="mt-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  const sample =
                    "Name,SKU,Price,Stock,Category,Brand,Status\nRichmond A5 Diary 2027,RM-A5-27,14.50,40,Diaries,Richmond,draft\n";
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(
                    new Blob([sample], { type: "text/csv" }),
                  );
                  a.download = "abbeygate-sample.csv";
                  a.click();
                }}
                className="text-xs text-brand-primary underline"
              >
                Sample CSV
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-xs font-bold text-brand-primary-dark"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importRows.length === 0}
                  onClick={() => {
                    const rowsToAdd = [...importRows];
                    setImportOpen(false);
                    confirmAction({
                      title: "Import Products?",
                      message: `Import ${rowsToAdd.length} product(s) from CSV?`,
                      confirmLabel: "Import",
                      onConfirm: async () => {
                        if (isLive) {
                          for (const row of rowsToAdd) {
                            await fetch("/api/products", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify(row),
                            });
                          }
                        }
                        setState((prev) => {
                          let nextId =
                            Math.max(6700, ...prev.products.map((x) => x.id)) + 1;
                          const added = rowsToAdd.map((p) => ({ id: nextId++, ...p }));
                          return { ...prev, products: [...added, ...prev.products] };
                        });
                        notify(`Imported ${rowsToAdd.length} product(s).`);
                      },
                    });
                  }}
                  className="h-9 rounded-[8px] bg-brand-gold px-3 text-xs font-bold text-brand-primary-dark disabled:opacity-50"
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
