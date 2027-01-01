"use client";

import React, { useState } from "react";
import { Pencil, X } from "lucide-react";
import { Button, Card, Dialog, ErrorText, Field, Tabs, inputClass } from "@/components/ui";
import { useAdminStore } from "@/context/AdminStoreContext";
import { api, messageOf } from "@/lib/api-client";
import { categoryTree } from "@/lib/categories";
import { usedByWebsite } from "@/lib/collections";
import type { AdminState, AttributeGroup, Category } from "@/types/admin";

/** Puts a new name in place of a choice, or takes it away when `next` is null. */
const swapTerm = (terms: string[], term: string, next: string | null) =>
  terms.flatMap((t) => (t !== term ? [t] : next === null ? [] : [next]));

function swapInState(prev: AdminState, group: AttributeGroup, term: string, next: string | null): AdminState {
  return {
    ...prev,
    attributes: prev.attributes.map((a) => (a.id === group.id ? { ...a, terms: swapTerm(a.terms, term, next) } : a)),
    products: prev.products.map((p) =>
      p.attributes[group.name]?.includes(term)
        ? { ...p, attributes: { ...p.attributes, [group.name]: swapTerm(p.attributes[group.name], term, next) } }
        : p,
    ),
  };
}

const countOf = (n: number) => `${n} ${n === 1 ? "product" : "products"}`;

type Editing =
  | { kind: "add-category" }
  | { kind: "edit-category"; category: Category }
  | { kind: "add-option"; group: AttributeGroup }
  | { kind: "edit-option"; group: AttributeGroup; term: string };

function NameDialog({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const { state, setState, notify } = useAdminStore();
  const [name, setName] = useState(
    editing.kind === "edit-category" ? editing.category.name : editing.kind === "edit-option" ? editing.term : "",
  );
  const [parentId, setParentId] = useState(editing.kind === "edit-category" ? editing.category.parentId : 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const title =
    editing.kind === "edit-category"
      ? "Edit category"
      : editing.kind === "add-category"
        ? "Add category"
        : editing.kind === "edit-option"
          ? `Edit ${editing.group.name.toLowerCase()}`
          : `Add to ${editing.group.name}`;

  const usedBy =
    editing.kind === "edit-option"
      ? state.products.filter((p) => p.attributes[editing.group.name]?.includes(editing.term)).length
      : 0;

  const tree = categoryTree(state.categories);
  const fixed = editing.kind === "edit-category" && usedByWebsite(editing.category);
  /** A category cannot go inside itself or anything below it. */
  const isBelow = (id: number, top: number): boolean =>
    id === top || state.categories.some((c) => c.id === id && c.parentId !== 0 && isBelow(c.parentId, top));
  const parents = editing.kind === "edit-category" ? tree.filter((c) => !isBelow(c.id, editing.category.id)) : tree;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return setError("Enter a name.");
    setBusy(true);
    setError("");
    try {
      if (editing.kind === "edit-category") {
        const { id } = editing.category;
        await api(`/api/categories/${id}`, "PUT", { name: clean, ...(!fixed && { parentId }) });
        setState((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === id ? { ...c, name: clean, parentId } : c)),
        }));
        notify("Category saved.");
      } else if (editing.kind === "add-category") {
        const created = await api<{ id: number; slug: string }>("/api/categories", "POST", { name: clean, parentId });
        setState((prev) => ({
          ...prev,
          categories: [...prev.categories, { ...created, name: clean, parentId, count: 0 }],
        }));
        notify("Category added. You can now choose it on a product.");
      } else if (editing.kind === "edit-option") {
        const { group, term } = editing;
        if (clean !== term) {
          if (group.terms.some((t) => t !== term && t.toLowerCase() === clean.toLowerCase())) {
            setBusy(false);
            return setError("That name already exists.");
          }
          await api(`/api/options/${group.id}`, "PUT", { term, name: clean });
          setState((prev) => swapInState(prev, group, term, clean));
          notify(`${term} renamed to ${clean}.`);
        }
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
            {busy ? "Saving…" : editing.kind === "edit-category" || editing.kind === "edit-option" ? "Save" : "Add"}
          </Button>
        </>
      }
    >
      <form id="name-form" onSubmit={(e) => void save(e)} className="flex flex-col gap-5">
        <Field
          label="Name"
          hint={
            editing.kind !== "edit-option"
              ? undefined
              : usedBy > 0
                ? `Used by ${countOf(usedBy)}, which will show the new name.`
                : "No product uses this yet."
          }
        >
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        {editing.kind === "add-category" || (editing.kind === "edit-category" && !fixed) ? (
          <Field
            label="Inside"
            hint={
              editing.kind === "add-category"
                ? "A new category does not get its own page or menu link on the website automatically."
                : undefined
            }
          >
            <select value={parentId} onChange={(e) => setParentId(Number(e.target.value))} className={inputClass}>
              <option value={0}>No parent (top level)</option>
              {parents.map((c) => (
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
  const { state, setState, notify, confirmAction } = useAdminStore();
  const [tab, setTab] = useState<"categories" | "options">("categories");
  const [editing, setEditing] = useState<Editing | null>(null);
  const products = state.products.filter((p) => p.status !== "trash");

  const deleteCategory = (category: Category, count: number) =>
    confirmAction({
      title: "Delete this category?",
      message:
        count > 0
          ? `“${category.name}” will be removed from ${countOf(count)}. The products stay on the website. This cannot be undone.`
          : `“${category.name}” has no products in it. This cannot be undone.`,
      confirmLabel: "Delete",
      danger: true,
      onConfirm: async () => {
        await api(`/api/categories/${category.id}`, "DELETE");
        setState((prev) => ({
          ...prev,
          categories: prev.categories.filter((c) => c.id !== category.id),
          products: prev.products.map((p) =>
            p.categoryIds.includes(category.id)
              ? { ...p, categoryIds: p.categoryIds.filter((id) => id !== category.id) }
              : p,
          ),
        }));
        notify("Category deleted.");
      },
    });

  const deleteOption = (group: AttributeGroup, term: string) => {
    const count = state.products.filter((p) => p.attributes[group.name]?.includes(term)).length;
    confirmAction({
      title: `Delete this ${group.name.toLowerCase()} choice?`,
      message:
        count > 0
          ? `“${term}” will be removed from ${countOf(count)}, and customers can no longer find them with this filter. The products stay on the website. This cannot be undone.`
          : `No product uses “${term}”. This cannot be undone.`,
      confirmLabel: "Delete",
      danger: true,
      onConfirm: async () => {
        await api(`/api/options/${group.id}`, "DELETE", { term, fromProducts: count > 0 });
        setState((prev) => swapInState(prev, group, term, null));
        notify(`${term} deleted.`);
      },
    });
  };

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
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-line px-5 py-3">
            <p className="text-brand-grey">Categories the website relies on can be edited but not deleted.</p>
            <Button onClick={() => setEditing({ kind: "add-category" })}>Add category</Button>
          </div>
          <ul className="divide-y divide-brand-line">
            {categoryTree(state.categories).map((c) => {
              const count = products.filter((p) => p.categoryIds.includes(c.id)).length;
              const hasInside = state.categories.some((x) => x.parentId === c.id);
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-2 hover:bg-brand-page">
                  <span className="w-full min-w-0 sm:w-auto sm:flex-1" style={{ paddingLeft: c.depth * 26 }}>
                    <span className={c.depth === 0 ? "font-bold text-brand-primary-dark" : ""}>{c.name}</span>
                    {c.slug === "diaries-notebooks-sale" ? (
                      <span className="ml-2 text-sm text-brand-grey">Old version, not used on the website</span>
                    ) : null}
                  </span>
                  <span className="mr-auto text-brand-grey tabular-nums sm:mr-0">
                    {count} {count === 1 ? "product" : "products"}
                  </span>
                  <span className="flex gap-2">
                    <Button
                      onClick={() => setEditing({ kind: "edit-category", category: c })}
                      aria-label={`Edit ${c.name}`}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      disabled={usedByWebsite(c) || hasInside}
                      title={
                        usedByWebsite(c)
                          ? "The website relies on this category"
                          : hasInside
                            ? "Delete or move the categories inside it first"
                            : undefined
                      }
                      onClick={() => deleteCategory(c, count)}
                      aria-label={`Delete ${c.name}`}
                    >
                      Delete
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <>
        <p className="border-b border-brand-line px-5 py-3.5 text-brand-grey">
          The choices you can tick when editing a product. Customers use them to filter products on the website. Use
          the pencil to rename one, or the cross to delete it.
        </p>
        <ul className="divide-y divide-brand-line">
          {state.attributes.map((a) => (
            <li key={a.id} className="grid items-start gap-3 px-5 py-4 sm:grid-cols-[140px_1fr_auto]">
              <strong className="pt-2 text-brand-primary-dark">{a.name}</strong>
              {a.terms.length > 0 ? (
                <ul className="flex flex-wrap gap-2">
                  {a.terms.map((term) => (
                    <li key={term} className="flex items-stretch rounded-sm border border-brand-line">
                      <button
                        type="button"
                        aria-label={`Edit ${term}`}
                        title="Rename"
                        onClick={() => setEditing({ kind: "edit-option", group: a, term })}
                        className="flex min-h-10 items-center gap-2 rounded-l-sm px-3 text-[15px] text-brand-body hover:bg-brand-tint hover:text-brand-primary-dark"
                      >
                        <span className="pt-0.5">{term}</span>
                        <Pencil size={13} className="text-brand-grey" aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${term}`}
                        title="Delete"
                        onClick={() => deleteOption(a, term)}
                        className="flex w-9 items-center justify-center rounded-r-sm border-l border-brand-line text-brand-grey hover:bg-brand-outlet hover:text-white"
                      >
                        <X size={15} aria-hidden />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="pt-2 text-brand-grey">None yet</p>
              )}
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
