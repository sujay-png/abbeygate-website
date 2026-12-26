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
  LayoutGrid,
  List,
} from "lucide-react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { formatGBP, getStockMeta, parseCsvLine } from "@/data/seed";
import { Badge, Card } from "@/components/ui/Primitives";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import type { Product } from "@/types/admin";

type ProdTab = "all" | "draft" | "publish" | "low" | "out" | "trash";
type ViewMode = "details" | "grid";

export function ManageProductsView({
  onEditProduct,
}: {
  onEditProduct: (product: Product) => void;
}) {
  const { state, setState, isLive, notify, confirmAction } = useAdminStore();

  const [tab, setTab] = useState<ProdTab>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("details");
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [brandFilter, setBrandFilter] = useState("");

  const [importOpen, setImportOpen] = useState(false);
  const [importName, setImportName] = useState("");
  const [importRows, setImportRows] = useState<Array<Omit<Product, "id">>>([]);

  const nonTrash = state.products.filter((p) => p.status !== "trash");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.products.filter((p) => {
      if (tab === "all" && p.status === "trash") return false;
      if (tab === "publish" && p.status !== "publish") return false;
      if (tab === "draft" && p.status !== "draft") return false;
      if (tab === "trash" && p.status !== "trash") return false;
      if (tab === "low" && (p.status === "trash" || getStockMeta(p).key !== "low"))
        return false;
      if (tab === "out" && (p.status === "trash" || getStockMeta(p).key !== "out"))
        return false;
      if (catFilter && p.category !== catFilter) return false;
      if (brandFilter && p.brand !== brandFilter) return false;
      if (q && !`${p.name} ${p.sku} ${p.category} ${p.brand}`.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [state.products, tab, search, catFilter, brandFilter]);

  const {
    page,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    pageItems,
  } = usePagination(filtered, 12);

  const stepStock = (p: Product, delta: number) => {
    const nextQty = Math.max(0, p.stockQty + delta);
    if (nextQty === p.stockQty) return;
    confirmAction({
      title: "Update Stock?",
      message: `Change stock for "${p.name}" from ${p.stockQty} to ${nextQty}?`,
      confirmLabel: "Update",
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

  const toggleStatus = (p: Product) => {
    const nextStatus = p.status === "publish" ? "draft" : "publish";
    confirmAction({
      title: nextStatus === "draft" ? "Move to Draft?" : "Publish Product?",
      message: `Change status of "${p.name}" to ${nextStatus === "draft" ? "Draft" : "Live"}?`,
      confirmLabel: nextStatus === "draft" ? "Draft" : "Publish",
      onConfirm: async () => {
        if (isLive) {
          const res = await fetch(`/api/products/${p.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: nextStatus }),
          });
          if (!res.ok) throw new Error("Failed to update.");
        }
        setState((prev) => ({
          ...prev,
          products: prev.products.map((x) =>
            x.id === p.id ? { ...x, status: nextStatus } : x,
          ),
        }));
        notify("Status updated.");
      },
    });
  };

  const duplicateProduct = (p: Product) => {
    confirmAction({
      title: "Duplicate Product?",
      message: `Create a draft copy of "${p.name}"?`,
      confirmLabel: "Duplicate",
      onConfirm: async () => {
        let newId = Math.max(6700, ...state.products.map((x) => x.id)) + 1;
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
    });
  };

  const moveToBin = (p: Product) => {
    confirmAction({
      title: "Move to Bin?",
      message: `Move "${p.name}" to the Bin?`,
      confirmLabel: "Move to Bin",
      tone: "danger",
      onConfirm: async () => {
        if (isLive) {
          const res = await fetch(`/api/products/${p.id}`, { method: "DELETE" });
          if (!res.ok) throw new Error("Failed to move.");
        }
        setState((prev) => ({
          ...prev,
          products: prev.products.map((x) =>
            x.id === p.id ? { ...x, status: "trash" } : x,
          ),
        }));
        notify("Moved to Bin.");
      },
    });
  };

  const restoreProduct = (p: Product) => {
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
    });
  };

  const deleteForever = (p: Product) => {
    confirmAction({
      title: "Delete Permanently?",
      message: `Permanently delete "${p.name}"?`,
      confirmLabel: "Delete",
      tone: "danger",
      onConfirm: async () => {
        if (isLive) {
          const res = await fetch(`/api/products/${p.id}?force=true`, {
            method: "DELETE",
          });
          if (!res.ok) throw new Error("Failed to delete.");
        }
        setState((prev) => ({
          ...prev,
          products: prev.products.filter((x) => x.id !== p.id),
        }));
        notify("Deleted.");
      },
    });
  };

  const exportCsv = () => {
    const lines = [
      "Name,SKU,Price,Stock,Category,Brand,Status",
      ...filtered.map((p) =>
        [
          `"${p.name.replace(/"/g, '""')}"`,
          p.sku,
          p.price,
          p.stockQty,
          `"${p.category}"`,
          `"${p.brand}"`,
          p.status,
        ].join(","),
      ),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = "abbeygate-products.csv";
    a.click();
    notify("Exported CSV.");
  };

  const tabs: Array<{ id: ProdTab; label: string; count: number }> = [
    { id: "all", label: "All Products", count: nonTrash.length },
    {
      id: "draft",
      label: "Drafts",
      count: state.products.filter((p) => p.status === "draft").length,
    },
    {
      id: "publish",
      label: "Live",
      count: state.products.filter((p) => p.status === "publish").length,
    },
    {
      id: "low",
      label: "Low Stock",
      count: nonTrash.filter((p) => getStockMeta(p).key === "low").length,
    },
    {
      id: "out",
      label: "Out of Stock",
      count: nonTrash.filter((p) => getStockMeta(p).key === "out").length,
    },
    {
      id: "trash",
      label: "Bin",
      count: state.products.filter((p) => p.status === "trash").length,
    },
  ];

  const renderActions = (p: Product, compact = false) =>
    p.status === "trash" ? (
      <>
        <button
          type="button"
          onClick={() => restoreProduct(p)}
          className="inline-flex items-center gap-1 rounded-[5px] border border-[#d4cfc7] bg-white px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
        >
          <RotateCcw size={13} /> Restore
        </button>
        <button
          type="button"
          onClick={() => deleteForever(p)}
          title="Delete permanently"
          className="rounded-[5px] border border-[#ecc2c2] bg-white p-1.5 text-[#922020] hover:bg-[#fdf0f0]"
        >
          <Trash2 size={14} />
        </button>
      </>
    ) : (
      <>
        <button
          type="button"
          onClick={() => onEditProduct(p)}
          className={`inline-flex items-center justify-center gap-1 rounded-[5px] border border-[#d4cfc7] bg-white px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:border-brand-primary hover:bg-brand-cream ${
            compact ? "flex-1" : ""
          }`}
        >
          <Pencil size={12} /> Edit
        </button>
        <button
          type="button"
          onClick={() => toggleStatus(p)}
          className={`inline-flex items-center justify-center gap-1 rounded-[5px] border border-[#d4cfc7] bg-white px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:border-brand-accent hover:bg-brand-tint ${
            compact ? "flex-1" : ""
          }`}
        >
          {p.status === "publish" ? (
            <>
              <FileText size={12} /> Draft
            </>
          ) : (
            <>
              <Check size={12} /> Live
            </>
          )}
        </button>
        <button
          type="button"
          onClick={() => duplicateProduct(p)}
          title="Duplicate"
          className="rounded-[5px] border border-[#d4cfc7] bg-white p-1.5 text-brand-primary-dark hover:bg-brand-tint"
        >
          <Copy size={13} />
        </button>
        <button
          type="button"
          onClick={() => moveToBin(p)}
          title="Move to Bin"
          className="rounded-[5px] border border-[#ecc2c2] bg-white p-1.5 text-[#922020] hover:bg-[#fdf0f0]"
        >
          <Trash2 size={13} />
        </button>
      </>
    );

  return (
    <div className="flex flex-col gap-4">
      {/* Crisp Tab Strip */}
      <div className="inline-flex w-fit flex-wrap gap-1 rounded-[6px] border border-[#dad5cc] bg-white p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setPage(1);
            }}
            className={`inline-flex items-center gap-1.5 rounded-[4px] px-3 py-1.5 text-[12.5px] transition ${
              tab === t.id
                ? "bg-brand-primary font-bold text-white"
                : "text-brand-grey hover:bg-brand-cream hover:text-brand-primary-dark"
            }`}
          >
            <span>{t.label}</span>
            <span
              className={`rounded-[3px] px-1.5 text-[10.5px] font-bold ${
                tab === t.id
                  ? "bg-white/20 text-white"
                  : "bg-brand-cream text-brand-primary-dark"
              }`}
            >
              {t.count}
            </span>
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        {/* Crisp Filter Toolbar + Grid / Details View Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#dad5cc] bg-[#faf9f6] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by category"
              value={catFilter}
              onChange={(e) => {
                setCatFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-[5px] border border-[#d4cfc7] bg-white px-2.5 text-sm outline-none focus:border-brand-primary"
            >
              <option value="">All categories</option>
              {state.categories.map((c) => (
                <option key={c.id}>{c.name}</option>
              ))}
            </select>
            <select
              aria-label="Filter by brand"
              value={brandFilter}
              onChange={(e) => {
                setBrandFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 rounded-[5px] border border-[#d4cfc7] bg-white px-2.5 text-sm outline-none focus:border-brand-primary"
            >
              <option value="">All brands</option>
              {state.brands.map((b) => (
                <option key={b.id}>{b.name}</option>
              ))}
            </select>

            {/* Grid / Details Toggle right next to filters */}
            <div
              className="inline-flex h-9 overflow-hidden rounded-[5px] border border-[#d4cfc7] bg-white"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                onClick={() => setViewMode("details")}
                title="Details view"
                aria-pressed={viewMode === "details"}
                className={`inline-flex items-center gap-1.5 px-2.5 text-xs font-bold transition ${
                  viewMode === "details"
                    ? "bg-brand-primary text-white"
                    : "text-brand-grey hover:bg-brand-cream hover:text-brand-primary-dark"
                }`}
              >
                <List size={14} />
                <span className="hidden sm:inline">Details</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                title="Grid view"
                aria-pressed={viewMode === "grid"}
                className={`inline-flex items-center gap-1.5 border-l border-[#d4cfc7] px-2.5 text-xs font-bold transition ${
                  viewMode === "grid"
                    ? "bg-brand-primary text-white"
                    : "text-brand-grey hover:bg-brand-cream hover:text-brand-primary-dark"
                }`}
              >
                <LayoutGrid size={14} />
                <span className="hidden sm:inline">Grid</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name or SKU..."
              className="h-9 min-w-[180px] rounded-[5px] border border-[#d4cfc7] bg-white px-3 text-sm outline-none focus:border-brand-primary"
            />
            <button
              type="button"
              onClick={() => {
                setImportName("");
                setImportRows([]);
                setImportOpen(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-[5px] border border-[#d4cfc7] bg-white px-3 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
            >
              <Upload size={13} /> Import
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-[5px] border border-[#d4cfc7] bg-white px-3 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
            >
              <Download size={13} /> Export
            </button>
          </div>
        </div>

        {/* DETAILS (TABLE) VIEW */}
        {viewMode === "details" ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#dad5cc] bg-white text-left text-[11px] uppercase tracking-wider text-brand-grey">
                  <th className="px-4 py-2.5">Product</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Stock</th>
                  <th className="px-4 py-2.5">Price</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#eee9e2]">
                {pageItems.map((p) => {
                  const st = getStockMeta(p);
                  return (
                    <tr key={p.id} className="hover:bg-brand-tint/40">
                      <td className="px-4 py-3">
                        <div className="flex min-w-[230px] items-center gap-3">
                          <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-[4px] border border-[#dad5cc] bg-brand-cream text-xs font-bold text-brand-primary">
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
                              onClick={() => onEditProduct(p)}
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
                        <div className="inline-flex items-center overflow-hidden rounded-[5px] border border-[#d4cfc7] bg-white">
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
                          {renderActions(p, false)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* GRID VIEW */
          <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {pageItems.map((p) => {
              const st = getStockMeta(p);
              return (
                <article
                  key={p.id}
                  className="flex flex-col overflow-hidden rounded-[6px] border border-[#dad5cc] bg-white transition hover:border-brand-primary"
                >
                  <button
                    type="button"
                    onClick={() => onEditProduct(p)}
                    className="relative aspect-[4/3] w-full overflow-hidden border-b border-[#eee9e2] bg-brand-cream text-left"
                  >
                    {p.image ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={p.image}
                        alt={p.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="grid h-full w-full place-items-center text-2xl font-bold text-brand-primary/35">
                        {p.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="absolute top-2 left-2 flex gap-1">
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
                    </div>
                  </button>

                  <div className="flex flex-1 flex-col gap-2 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onEditProduct(p)}
                        className="line-clamp-2 text-left text-[13.5px] font-bold text-brand-primary-dark hover:text-brand-primary hover:underline"
                      >
                        {p.name}
                      </button>
                      <strong className="shrink-0 text-[14px] text-brand-primary">
                        {formatGBP(p.price)}
                      </strong>
                    </div>

                    <div className="text-[11.5px] text-brand-grey">
                      {p.sku || `#${p.id}`} · {p.category || "Uncategorized"}
                    </div>

                    <div className="mt-auto flex items-center justify-between pt-2">
                      <Badge tone={st.tone}>{st.label}</Badge>
                      <div className="inline-flex items-center overflow-hidden rounded-[5px] border border-[#d4cfc7] bg-white">
                        <button
                          type="button"
                          onClick={() => stepStock(p, -1)}
                          className="h-6 w-6 bg-brand-cream text-xs font-bold text-brand-primary-dark hover:bg-brand-soft"
                        >
                          −
                        </button>
                        <span className="min-w-[28px] text-center text-xs font-bold">
                          {p.stockQty}
                        </span>
                        <button
                          type="button"
                          onClick={() => stepStock(p, 1)}
                          className="h-6 w-6 bg-brand-cream text-xs font-bold text-brand-primary-dark hover:bg-brand-soft"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 border-t border-[#eee9e2] pt-2.5">
                      {renderActions(p, true)}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-brand-grey">
            No products found.
          </div>
        ) : (
          <Pagination
            page={page}
            pageSize={pageSize}
            totalItems={totalItems}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[12, 24, 48]}
          />
        )}
      </Card>

      {importOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-brand-body/50 p-4">
          <div className="w-full max-w-md rounded-[6px] border border-[#dad5cc] bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-brand-primary-dark">
              Import Products (CSV)
            </h3>
            <p className="mt-1 mb-3 text-xs text-brand-grey">
              Name, SKU, Price, Stock, Category, Brand, Status
            </p>
            <label className="block cursor-pointer">
              <div className="grid h-24 place-items-center rounded-[5px] border-2 border-dashed border-[#c8c1b6] bg-brand-cream text-xs font-bold text-brand-primary">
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
                  className="h-9 rounded-[5px] border border-[#d4cfc7] px-3 text-xs font-bold text-brand-primary-dark"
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
                  className="h-9 rounded-[5px] bg-brand-primary px-3 text-xs font-bold text-white disabled:opacity-50"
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
