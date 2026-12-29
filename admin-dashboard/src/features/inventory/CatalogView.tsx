"use client";

import React, { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { slugify } from "@/data/seed";
import { Card } from "@/components/ui/Primitives";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import type { OrganiseTab } from "@/types/admin";

function readImage(file: File | undefined, cb: (dataUrl: string) => void) {
  if (!file) return;
  const r = new FileReader();
  r.onload = () => cb(String(r.result || ""));
  r.readAsDataURL(file);
}

const LABELS: Record<OrganiseTab, string> = {
  categories: "Category",
  brands: "Brand",
  attributes: "Attribute",
  tags: "Tag",
};

export function CatalogView() {
  const { state, setState, isLive, notify, confirmAction } = useAdminStore();
  const [orgTab, setOrgTab] = useState<OrganiseTab>("categories");
  const [search, setSearch] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [parent, setParent] = useState("");
  const [terms, setTerms] = useState("");
  const [image, setImage] = useState("");

  const resetForm = (nextTab: OrganiseTab = orgTab) => {
    setOrgTab(nextTab);
    setEditId(null);
    setName("");
    setSlug("");
    setParent("");
    setTerms("");
    setImage("");
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) {
      notify("Please enter a name.");
      return;
    }
    const cleanSlug = slug.trim() || slugify(clean);
    const parentObj = state.categories.find((c) => c.name === parent);
    const parsedTerms = terms
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    const singular = LABELS[orgTab];

    confirmAction({
      title: editId ? `Update ${singular}?` : `Add ${singular}?`,
      message: `Are you sure you want to ${editId ? "update" : "create"} ${singular.toLowerCase()} "${clean}"?`,
      confirmLabel: editId ? "Update" : "Add",
      onConfirm: async () => {
        let savedId = editId || `${orgTab[0]}-${Date.now()}`;
        if (isLive) {
          const endpoint = editId
            ? `/api/taxonomies/${orgTab}/${editId}`
            : `/api/taxonomies/${orgTab}`;
          const res = await fetch(endpoint, {
            method: editId ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: clean,
              slug: cleanSlug,
              parentId: parentObj ? Number(parentObj.id) || undefined : undefined,
              terms: parsedTerms,
            }),
          });
          if (!res.ok) throw new Error(`Failed to save ${singular.toLowerCase()}.`);
          const json = (await res.json()) as { id?: number };
          if (json.id) savedId = String(json.id);
        }

        setState((prev) => {
          if (orgTab === "categories") {
            const item = { id: savedId, name: clean, slug: cleanSlug, parent, image };
            return {
              ...prev,
              categories: editId
                ? prev.categories.map((x) => (x.id === editId ? item : x))
                : [...prev.categories, item],
            };
          }
          if (orgTab === "brands") {
            const item = { id: savedId, name: clean, slug: cleanSlug, image };
            return {
              ...prev,
              brands: editId
                ? prev.brands.map((x) => (x.id === editId ? item : x))
                : [...prev.brands, item],
            };
          }
          if (orgTab === "attributes") {
            const item = { id: savedId, name: clean, slug: cleanSlug, terms: parsedTerms };
            return {
              ...prev,
              attributes: editId
                ? prev.attributes.map((x) => (x.id === editId ? item : x))
                : [...prev.attributes, item],
            };
          }
          const item = { id: savedId, name: clean, slug: cleanSlug };
          return {
            ...prev,
            tags: editId
              ? prev.tags.map((x) => (x.id === editId ? item : x))
              : [...prev.tags, item],
          };
        });
        notify(editId ? `${singular} updated.` : `${singular} added.`);
        resetForm();
      },
    });
  };

  const list = state[orgTab].filter(
    (x) =>
      !search.trim() ||
      x.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      x.slug.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const pager = usePagination(list, 10);

  return (
    <div className="flex flex-col gap-4">
      <div className="inline-flex w-fit flex-wrap gap-1 rounded-[10px] bg-white p-1 shadow-xs">
        {(["categories", "attributes", "tags", "brands"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => resetForm(t)}
            className={`rounded-[8px] px-4 py-2 text-[13.5px] font-bold capitalize transition ${
              orgTab === t
                ? "bg-brand-primary text-white"
                : "text-brand-grey hover:text-brand-primary-dark"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[310px_1fr]">
        <Card className="p-5">
          <form onSubmit={handleSave} className="flex flex-col gap-3">
            <h2 className="text-[15px] font-bold text-brand-primary-dark">
              {editId ? `Edit ${LABELS[orgTab]}` : `Add ${LABELS[orgTab]}`}
            </h2>

            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Name *
              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!editId) setSlug(slugify(e.target.value));
                }}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Slug
              <input
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>

            {orgTab === "categories" ? (
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Parent Category
                <select
                  value={parent}
                  onChange={(e) => setParent(e.target.value)}
                  className="h-9 rounded-[8px] border border-brand-primary-dark/20 bg-white px-2.5 text-sm font-normal outline-none focus:border-brand-accent"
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
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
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
                    {image ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      "Upload image"
                    )}
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => readImage(e.target.files?.[0], setImage)}
                  />
                </label>
              </div>
            ) : null}

            <div className="mt-1 flex gap-2">
              <button
                type="submit"
                className="h-9 flex-1 rounded-[8px] bg-brand-primary text-sm font-bold text-white hover:bg-brand-primary-dark"
              >
                {editId ? "Update" : `Add ${LABELS[orgTab]}`}
              </button>
              {editId ? (
                <button
                  type="button"
                  onClick={() => resetForm()}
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
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${orgTab}...`}
              className="h-9 min-w-[200px] rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm outline-none focus:border-brand-accent"
            />
            <span className="text-xs text-brand-grey">{list.length} items</span>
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
                {pager.pageItems.map((item) => {
                  const itemTerms =
                    "terms" in item && Array.isArray(item.terms)
                      ? (item.terms as string[])
                      : null;
                  const itemParent =
                    "parent" in item && typeof item.parent === "string"
                      ? item.parent
                      : null;
                  const itemImage =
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
                        {itemTerms ? (
                          <div className="flex flex-wrap gap-1">
                            {itemTerms.map((t) => (
                              <span
                                key={t}
                                className="rounded-[8px] bg-brand-cream px-2 py-0.5 text-[11.5px]"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        ) : itemParent !== null ? (
                          itemParent || "Top level"
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditId(item.id);
                              setName(item.name);
                              setSlug(item.slug);
                              setParent(itemParent ?? "");
                              setTerms(itemTerms ? itemTerms.join(", ") : "");
                              setImage(itemImage);
                            }}
                            className="inline-flex items-center gap-1 rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                          >
                            <Pencil size={13} /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              confirmAction({
                                title: `Delete ${LABELS[orgTab]}?`,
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
                                    [orgTab]: prev[orgTab].filter((x) => x.id !== item.id),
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
          <Pagination
            page={pager.page}
            pageSize={pager.pageSize}
            totalItems={pager.totalItems}
            onPageChange={pager.setPage}
            onPageSizeChange={pager.setPageSize}
            pageSizeOptions={[10, 25, 50]}
          />
        </Card>
      </div>
    </div>
  );
}
