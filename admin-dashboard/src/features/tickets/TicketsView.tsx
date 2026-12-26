"use client";

import React, { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { Badge, Card } from "@/components/ui/Primitives";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import type { TicketPriority, TicketStatus } from "@/types/admin";

export function TicketsView({
  modalOpen,
  onSetModalOpen,
}: {
  modalOpen: boolean;
  onSetModalOpen: (open: boolean) => void;
}) {
  const { state, setState, ticketsNote, notify, confirmAction } = useAdminStore();
  const [filter, setFilter] = useState<"all" | TicketStatus>("all");
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [customer, setCustomer] = useState("");
  const [priority, setPriority] = useState<TicketPriority>("Normal");
  const [note, setNote] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.tickets.filter((t) => {
      if (filter !== "all" && t.status !== filter) return false;
      if (q && !`${t.id} ${t.subject} ${t.customer}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [state.tickets, filter, search]);

  const pager = usePagination(filtered, 10);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !customer.trim()) return;
    const snap = {
      subject: subject.trim(),
      customer: customer.trim(),
      priority,
      note: note.trim(),
    };
    setSubject("");
    setCustomer("");
    setNote("");
    onSetModalOpen(false);

    confirmAction({
      title: "Create Ticket?",
      message: `Create support ticket "${snap.subject}" for ${snap.customer}?`,
      confirmLabel: "Create",
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          tickets: [
            {
              id: `T-${105 + prev.tickets.length}`,
              ...snap,
              status: "open",
              date: "Today",
            },
            ...prev.tickets,
          ],
        }));
        notify("Support ticket created.");
      },
    });
  };

  return (
    <>
      {ticketsNote ? (
        <div className="mb-3 rounded-[8px] border border-brand-soft bg-brand-tint px-4 py-2.5 text-xs text-brand-accent">
          {ticketsNote}
        </div>
      ) : null}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-primary-dark/14 px-4 py-3">
          <div className="flex flex-wrap gap-1 rounded-[8px] bg-brand-cream p-1">
            {(["all", "open", "resolved"] as const).map((k) => {
              const count =
                k === "all"
                  ? state.tickets.length
                  : state.tickets.filter((t) => t.status === k).length;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[13px] capitalize ${
                    filter === k
                      ? "bg-white font-bold text-brand-primary-dark shadow-xs"
                      : "text-brand-grey"
                  }`}
                >
                  <span>{k}</span>
                  <span className="text-[11px] opacity-75">{count}</span>
                </button>
              );
            })}
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket or customer..."
            className="h-9 min-w-[200px] rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm outline-none focus:border-brand-accent"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-brand-primary-dark/14 bg-[#fbf8f1] text-left text-[11.5px] uppercase tracking-wider text-brand-grey">
                <th className="px-4 py-3">Ticket</th>
                <th className="px-4 py-3">Subject</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-primary-dark/10">
              {pager.pageItems.map((t) => (
                <tr key={t.id} className="hover:bg-brand-tint/35">
                  <td className="px-4 py-3 font-bold text-brand-primary-dark">#{t.id}</td>
                  <td className="px-4 py-3">
                    <strong>{t.subject}</strong>
                    <div className="text-xs text-brand-grey">{t.note || t.date}</div>
                  </td>
                  <td className="px-4 py-3">{t.customer}</td>
                  <td className="px-4 py-3">
                    <Badge tone={t.priority === "High" ? "danger" : "teal"}>
                      {t.priority}
                    </Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={t.status === "resolved" ? "success" : "warning"}>
                      {t.status === "resolved" ? "Resolved" : "Open"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          confirmAction({
                            title: t.status === "resolved" ? "Reopen Ticket?" : "Resolve Ticket?",
                            message: `Update status for ticket #${t.id} (${t.subject})?`,
                            confirmLabel: t.status === "resolved" ? "Reopen" : "Resolve",
                            onConfirm: () => {
                              setState((prev) => ({
                                ...prev,
                                tickets: prev.tickets.map((x) =>
                                  x.id === t.id
                                    ? {
                                        ...x,
                                        status:
                                          x.status === "resolved" ? "open" : "resolved",
                                      }
                                    : x,
                                ),
                              }));
                              notify("Ticket updated.");
                            },
                          })
                        }
                        className="rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                      >
                        {t.status === "resolved" ? "Reopen" : "Resolve"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmAction({
                            title: "Delete Ticket?",
                            message: `Are you sure you want to delete ticket #${t.id}?`,
                            confirmLabel: "Delete",
                            tone: "danger",
                            onConfirm: () => {
                              setState((prev) => ({
                                ...prev,
                                tickets: prev.tickets.filter((x) => x.id !== t.id),
                              }));
                              notify("Ticket deleted.");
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
              No tickets found.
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
            className="w-full max-w-md rounded-[10px] border border-brand-primary-dark/15 bg-white p-6 shadow-xl"
          >
            <h3 className="mb-4 text-lg font-bold text-brand-primary-dark">
              New Support Ticket
            </h3>
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Subject *
                <input required value={subject} onChange={(e) => setSubject(e.target.value)} className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent" />
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Customer *
                  <input required value={customer} onChange={(e) => setCustomer(e.target.value)} className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent" />
                </label>
                <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                  Priority
                  <select value={priority} onChange={(e) => setPriority(e.target.value as TicketPriority)} className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-2.5 text-sm font-normal outline-none focus:border-brand-accent">
                    <option>Normal</option>
                    <option>High</option>
                    <option>Low</option>
                  </select>
                </label>
              </div>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Note
                <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="rounded-[8px] border border-brand-primary-dark/20 p-2.5 text-sm font-normal outline-none focus:border-brand-accent" />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => onSetModalOpen(false)} className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-4 text-sm font-bold text-brand-primary-dark hover:bg-brand-cream">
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
