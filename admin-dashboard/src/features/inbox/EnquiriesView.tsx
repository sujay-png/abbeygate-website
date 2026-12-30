"use client";

import React, { useState } from "react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { Conversation } from "@/features/inbox/Conversation";
import { InboxList, NotConnected } from "@/features/inbox/InboxList";
import { api } from "@/lib/api-client";
import type { Enquiry } from "@/types/admin";

export function EnquiriesView() {
  const { state, setState, notify } = useAdminStore();
  const [openId, setOpenId] = useState<number | null>(null);
  if (!state.inbox) return <NotConnected />;
  const { enquiries } = state.inbox;
  const open = enquiries.find((e) => e.id === openId);

  const update = (id: number, change: (e: Enquiry) => Enquiry) =>
    setState((prev) => ({
      ...prev,
      inbox: prev.inbox && { ...prev.inbox, enquiries: prev.inbox.enquiries.map((e) => (e.id === id ? change(e) : e)) },
    }));

  return (
    <>
      <InboxList
        noun="enquiries"
        empty="No enquiries are waiting for a reply."
        tabs={[
          { id: "to-reply", label: "To reply" },
          { id: "done", label: "Done" },
          { id: "all", label: "All" },
        ]}
        rows={enquiries.map((e) => ({
          id: e.id,
          title: e.company || e.name,
          from: [e.company ? e.name : "", e.email].filter(Boolean).join(", "),
          about: [e.type, e.message].filter(Boolean).join(": "),
          date: e.date,
          tab: e.done ? "done" : "to-reply",
          badge: e.done
            ? e.replies.length > 0
              ? { label: "Replied", tone: "success" as const }
              : null
            : { label: "New", tone: "warning" as const },
        }))}
        onOpen={setOpenId}
      />
      {open ? (
        <Conversation
          title={open.type}
          email={open.email}
          done={open.done}
          doneLabel="Mark as done"
          reopenLabel="Move to To reply"
          about={
            <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5">
              {[
                { label: "Name", value: open.name },
                { label: "Company", value: open.company },
                { label: "Email", value: open.email },
                ...open.details,
              ]
                .filter((d) => d.value)
                .map((d) => (
                  <React.Fragment key={d.label}>
                    <dt className="text-brand-grey">{d.label}</dt>
                    <dd className="min-w-0 font-bold break-words text-brand-primary-dark">{d.value}</dd>
                  </React.Fragment>
                ))}
            </dl>
          }
          messages={[
            ...(open.message
              ? [{ id: "first", fromStaff: false, author: open.name, message: open.message, date: open.date }]
              : []),
            ...open.replies.map((r, i) => ({ id: `reply-${i}`, fromStaff: true, author: "", ...r })),
          ]}
          onReply={async (message) => {
            await api(`/api/enquiries/${open.id}`, "POST", { message });
            update(open.id, (e) => ({
              ...e,
              done: true,
              replies: [...e.replies, { message, date: new Date().toISOString() }],
            }));
            notify("Reply sent.");
          }}
          onSetDone={async (done) => {
            await api(`/api/enquiries/${open.id}`, "PUT", { done });
            update(open.id, (e) => ({ ...e, done }));
            notify(done ? "Marked as done." : "Moved to To reply.");
          }}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </>
  );
}
