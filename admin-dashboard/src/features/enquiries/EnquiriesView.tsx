"use client";

import React, { useMemo, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { Badge, Card } from "@/components/ui/Primitives";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import type { Enquiry, EnquiryStatus } from "@/types/admin";

const TABS: Array<{ key: "all" | EnquiryStatus; label: string }> = [
  { key: "all", label: "All" },
  { key: "new", label: "New" },
  { key: "in-progress", label: "In Progress" },
  { key: "replied", label: "Replied" },
];

export function EnquiriesView({
  modalOpen,
  onSetModalOpen,
}: {
  modalOpen: boolean;
  onSetModalOpen: (open: boolean) => void;
}) {
  const { state, setState, enquiriesNote, notify, confirmAction } = useAdminStore();
  const [filter, setFilter] = useState<"all" | EnquiryStatus>("all");
  const [search, setSearch] = useState("");
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [qty, setQty] = useState("");
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.enquiries.filter((e) => {
      if (filter !== "all" && e.status !== filter) return false;
      if (q && !`${e.name} ${e.company} ${e.topic}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.enquiries, filter, search]);

  const pager = usePagination(filtered, 10);

  const openEdit = (enq: Enquiry) => {
    setEditId(enq.id);
    setName(enq.name);
    setCompany(enq.company);
    setEmail(enq.email);
    setQty(enq.qty ? String(enq.qty) : "");
    setTopic(enq.topic);
    setNotes(enq.notes);
    onSetModalOpen(true);
  };

  const resetModal = () => {
    setEditId(null);
    setName("");
    setCompany("");
    setEmail("");
    setQty("");
    setTopic("");
    setNotes("");
    onSetModalOpen(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !topic.trim()) return;
    const snap = {
      editId,
      name: name.trim(),
      company: company.trim(),
      email: email.trim(),
      qty: qty ? Number(qty) : null,
      topic: topic.trim(),
      notes: notes.trim(),
    };
    resetModal();

    confirmAction({
      title: snap.editId ? "Update Enquiry?" : "Save Enquiry?",
      message: `${snap.editId ? "Save changes to" : "Add"} enquiry "${snap.topic}" for ${snap.name}?`,
      confirmLabel: snap.editId ? "Update" : "Save",
      onConfirm: () => {
        setState((prev) => {
          if (snap.editId) {
            return {
              ...prev,
              enquiries: prev.enquiries.map((x) =>
                x.id === snap.editId ? { ...x, ...snap } : x,
              ),
            };
          }
          return {
            ...prev,
            enquiries: [
              {
                id: `e-${Date.now()}`,
                name: snap.name,
                company: snap.company,
                email: snap.email,
                qty: snap.qty,
                topic: snap.topic,
                notes: snap.notes,
                status: "new",
                date: "Today",
              },
              ...prev.enquiries,
            ],
          };
        });
        notify(snap.editId ? "Enquiry updated." : "Enquiry saved.");
      },
    });
  };

  return (
    <>
      {enquiriesNote ? (
        <div className="mb-3 rounded-[8px] border border-brand-soft bg-brand-tint px-4 py-2.5 text-xs text-brand-accent">
          {enquiriesNote}
        </div>
      ) : null}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-primary-dark/14 px-4 py-3">
          <div className="flex flex-wrap gap-1 rounded-[8px] bg-brand-cream p-1">
            {TABS.map((t) => {
              const count =
                t.key === "all"
                  ? state.enquiries.length
                  : state.enquiries.filter((e) => e.status === t.key).length;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilter(t.key)}
                  className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[13px] ${
                    filter === t.key
                      ? "bg-white font-bold text-brand-primary-dark shadow-xs"
                      : "text-brand-grey"
                  }`}
                >
                  <span>{t.label}</span>
                  <span className="text-[11px] opacity-75">{count}</span>
                </button>
              );
            })}
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer or topic..."
            className="h-9 min-w-[200px] rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm outline-none focus:border-brand-accent"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-brand-primary-dark/14 bg-[#fbf8f1] text-left text-[11.5px] uppercase tracking-wider text-brand-grey">
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Request</th>
                <th className="px-4 py-3">Quantity</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-primary-dark/10">
              {pager.pageItems.map((enq) => (
                <tr key={enq.id} className="hover:bg-brand-tint/35">
                  <td className="px-4 py-3">
                    <strong className="text-brand-primary-dark">{enq.name}</strong>
                    <div className="text-xs text-brand-grey">
                      {enq.company || enq.email}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <strong>{enq.topic}</strong>
                    <div className="text-xs text-brand-grey">{enq.notes || enq.date}</div>
                  </td>
                  <td className="px-4 py-3">{enq.qty ? `${enq.qty} units` : "—"}</td>
                  <td className="px-4 py-3">
                    <Badge
                      tone={
                        enq.status === "replied"
                          ? "success"
                          : enq.status === "in-progress"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {enq.status === "replied"
                        ? "Replied"
                        : enq.status === "in-progress"
                          ? "In Progress"
                          : "New"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(enq)}
                        className="inline-flex items-center gap-1 rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmAction({
                            title: enq.status === "replied" ? "Reopen Enquiry?" : "Mark Replied?",
                            message: `Update status for "${enq.topic}" (${enq.name})?`,
                            confirmLabel: enq.status === "replied" ? "Reopen" : "Mark Replied",
                            onConfirm: () => {
                              setState((prev) => ({
                                ...prev,
                                enquiries: prev.enquiries.map((x) =>
                                  x.id === enq.id
                                    ? {
                                        ...x,
                                        status: x.status === "replied" ? "new" : "replied",
                                      }
                                    : x,
                                ),
                              }));
                              notify("Enquiry status updated.");
                            },
                          })
                        }
                        className="rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                      >
                        {enq.status === "replied" ? "Reopen" : "Mark Replied"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmAction({
                            title: "Delete Enquiry?",
                            message: `Are you sure you want to delete "${enq.topic}"?`,
                            confirmLabel: "Delete",
                            tone: "danger",
                            onConfirm: () => {
                              setState((prev) => ({
                                ...prev,
                                enquiries: prev.enquiries.filter((x) => x.id !== enq.id),
                              }));
                              notify("Enquiry deleted.");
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
              ))}
            </tbody>
          </table>
          {filtered.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-brand-grey">
              No enquiries found.
            </div>
          ) : null}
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

      {modalOpen ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-brand-body/50 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-[10px] border border-brand-primary-dark/15 bg-white p-6 shadow-xl"
          >
            <h3 className="mb-4 text-lg font-bold text-brand-primary-dark">
              {editId ? "Edit Enquiry" : "Add Enquiry"}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Customer *
                <input required value={name} onChange={(e) => setName(e.target.value)} className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent" />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Company
                <input value={company} onChange={(e) => setCompany(e.target.value)} className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent" />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Email
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent" />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Quantity
                <input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent" />
              </label>
            </div>
            <label className="mt-3 flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Product / Request *
              <input required value={topic} onChange={(e) => setTopic(e.target.value)} className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent" />
            </label>
            <label className="mt-3 flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Notes
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-[8px] border border-brand-primary-dark/20 p-2.5 text-sm font-normal outline-none focus:border-brand-accent" />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={resetModal} className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-4 text-sm font-bold text-brand-primary-dark hover:bg-brand-cream">
                Cancel
              </button>
              <button type="submit" className="h-9 rounded-[8px] bg-brand-gold px-4 text-sm font-bold text-brand-primary-dark hover:bg-[#c19f3e]">
                Continue
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
