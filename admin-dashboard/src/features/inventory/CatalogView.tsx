"use client";

import React, { useState } from "react";
import { Button, Card, Dialog, ErrorText, Field, Tabs, inputClass } from "@/components/ui";
import { useAdminStore } from "@/context/AdminStoreContext";
import { api, messageOf } from "@/lib/api-client";
import { categoryTree } from "@/lib/categories";
import type { AttributeGroup, Category } from "@/types/admin";

type Editing =
  | { kind: "add-category" }
  | { kind: "rename"; category: Category }
  | { kind: "add-option"; group: AttributeGroup };

function NameDialog({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const { state, setState, notify } = useAdminStore();
  const [name, setName] = useState(editing.kind === "rename" ? editing.category.name : "");
  const [parentId, setParentId] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const title =
    editing.kind === "rename"
      ? "Rename category"
      : editing.kind === "add-category"
        ? "Add category"
        : `Add to ${editing.group.name}`;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return setError("Enter a name.");
    setBusy(true);
    setError("");
    try {
      if (editing.kind === "rename") {
        const { id } = editing.category;
        await api(`/api/categories/${id}`, "PUT", { name: clean });
        setState((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === id ? { ...c, name: clean } : c)),
        }));
        notify("Category renamed.");
      } else if (editing.kind === "add-category") {
        const created = await api<{ id: number; slug: string }>("/api/categories", "POST", { name: clean, parentId });
        setState((prev) => ({
          ...prev,
          categories: [...prev.categories, { ...created, name: clean, parentId, count: 0 }],
        }));
        notify("Category added. You can now choose it on a product.");
      } else {
        const { id } = editing.group;
        await api(`/api/options/${id}`, "POST", { name: clean });
        setState((prev) => ({
          ...prev,
          attributes: prev.attributes.map((a) => (a.id === id ? { ...a, terms: [...a.terms, clean] } : a)),
        }));
        notify(`${clean} added. You can now choose it on a product.`);
      }
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={title}
      width="max-w-md"
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="name-form" variant="primary" disabled={busy}>
            {busy ? "Saving…" : editing.kind === "rename" ? "Save name" : "Add"}
          </Button>
        </>
      }
    >
      <form id="name-form" onSubmit={(e) => void save(e)} className="flex flex-col gap-5">
        <Field label="Name">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        {editing.kind === "add-category" ? (
          <Field label="Inside" hint="A new category does not get its own page or menu link on the website automatically.">
            <select value={parentId} onChange={(e) => setParentId(Number(e.target.value))} className={inputClass}>
              <option value={0}>No parent (top level)</option>
              {categoryTree(state.categories).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.path}
                </option>
              ))}
            </select>
          </Field>
        ) : null}
      </form>
      <ErrorText>{error}</ErrorText>
    </Dialog>
  );
}

export function CatalogView() {
  const { state } = useAdminStore();
  const [tab, setTab] = useState<"categories" | "options">("categories");
  const [editing, setEditing] = useState<Editing | null>(null);
  const products = state.products.filter((p) => p.status !== "trash");

  return (
    <Card>
      <Tabs
        label="Show"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "categories", label: "Categories", count: state.categories.length },
          { id: "options", label: "Product options", count: state.attributes.length },
        ]}
      />
      {tab === "categories" ? (
        <>
          <div className="flex justify-end border-b border-brand-line px-5 py-3">
            <Button onClick={() => setEditing({ kind: "add-category" })}>Add category</Button>
          </div>
          <ul className="divide-y divide-brand-line">
            {categoryTree(state.categories).map((c) => {
              const count = products.filter((p) => p.categoryIds.includes(c.id)).length;
              return (
                <li key={c.id} className="flex items-center gap-4 px-5 py-2 hover:bg-brand-page">
                  <span className="min-w-0 flex-1" style={{ paddingLeft: c.depth * 26 }}>
                    <span className={c.depth === 0 ? "font-bold text-brand-primary-dark" : ""}>{c.name}</span>
                    {c.slug === "diaries-notebooks-sale" ? (
                      <span className="ml-2 text-sm text-brand-grey">Old version, not used on the website</span>
                    ) : null}
                  </span>
                  <span className="text-brand-grey tabular-nums">
                    {count} {count === 1 ? "product" : "products"}
                  </span>
                  <Button onClick={() => setEditing({ kind: "rename", category: c })} aria-label={`Rename ${c.name}`}>
                    Rename
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
        <p className="border-b border-brand-line px-5 py-3.5 text-brand-grey">
          The choices you can tick when editing a product. Customers use them to filter products on the website.
        </p>
        <ul className="divide-y divide-brand-line">
          {state.attributes.map((a) => (
            <li key={a.id} className="grid items-start gap-3 px-5 py-4 sm:grid-cols-[140px_1fr_auto]">
              <strong className="pt-2 text-brand-primary-dark">{a.name}</strong>
              <p className="pt-2 text-brand-grey">{a.terms.join(", ") || "None yet"}</p>
              <Button
                className="justify-self-start"
                aria-label={`Add to ${a.name}`}
                onClick={() => setEditing({ kind: "add-option", group: a })}
              >
                Add
              </Button>
            </li>
          ))}
        </ul>
        </>
      )}
      {editing ? <NameDialog editing={editing} onClose={() => setEditing(null)} /> : null}
    </Card>
  );
}
