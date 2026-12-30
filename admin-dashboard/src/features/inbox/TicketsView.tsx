"use client";

import React, { useEffect, useState } from "react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { Conversation } from "@/features/inbox/Conversation";
import { InboxList, NotConnected } from "@/features/inbox/InboxList";
import { api, messageOf } from "@/lib/api-client";
import type { Ticket, TicketMessage } from "@/types/admin";

const BADGES = {
  "to-reply": { label: "To reply", tone: "warning" },
  waiting: { label: "Waiting for customer", tone: "neutral" },
  resolved: { label: "Resolved", tone: "success" },
} as const;

function TicketDialog({ ticket, onClose }: { ticket: Ticket; onClose: () => void }) {
  const { setState, notify } = useAdminStore();
  const [messages, setMessages] = useState<TicketMessage[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [resolve, setResolve] = useState(false);

  useEffect(() => {
    let open = true;
    api<TicketMessage[]>(`/api/tickets/${ticket.id}`)
      .then((loaded) => {
        if (open) setMessages(loaded);
      })
      .catch((err) => {
        if (open) setLoadError(messageOf(err));
      });
    return () => {
      open = false;
    };
  }, [ticket.id]);

  const setTicketState = (state: Ticket["state"]) =>
    setState((prev) => ({
      ...prev,
      inbox: prev.inbox && {
        ...prev.inbox,
        tickets: prev.inbox.tickets.map((t) => (t.id === ticket.id ? { ...t, state } : t)),
      },
    }));

  return (
    <Conversation
      title={`Ticket ${ticket.number}`}
      email={ticket.email}
      done={ticket.state === "resolved"}
      doneLabel="Mark as resolved"
      reopenLabel="Reopen"
      loading={!messages && !loadError}
      loadError={loadError}
      messages={messages ?? []}
      about={
        <p>
          <strong className="block text-brand-primary-dark">{ticket.subject}</strong>
          <span className="text-brand-grey">
            {[ticket.customer, ticket.category, ticket.orderId && `Order ${ticket.orderId}`].filter(Boolean).join(", ")}
          </span>
        </p>
      }
      extra={
        <label className="flex min-h-9 items-center gap-3">
          <input
            type="checkbox"
            checked={resolve}
            onChange={() => setResolve((prev) => !prev)}
            className="size-[18px]"
          />
          <span className="pt-0.5">Mark as resolved after sending</span>
        </label>
      }
      onReply={async (message) => {
        await api(`/api/tickets/${ticket.id}`, "POST", { message, resolve });
        setTicketState(resolve ? "resolved" : "waiting");
        notify("Reply sent.");
      }}
      onSetDone={async (resolved) => {
        await api(`/api/tickets/${ticket.id}`, "PUT", { resolved });
        setTicketState(resolved ? "resolved" : "to-reply");
        notify(resolved ? "Ticket resolved." : "Ticket reopened.");
      }}
      onClose={onClose}
    />
  );
}

export function TicketsView() {
  const { state } = useAdminStore();
  const [openId, setOpenId] = useState<number | null>(null);
  if (!state.inbox) return <NotConnected />;
  const { tickets } = state.inbox;
  const open = tickets.find((t) => t.id === openId);

  return (
    <>
      <InboxList
        noun="tickets"
        empty="No tickets are waiting for a reply."
        tabs={[
          { id: "to-reply", label: "To reply" },
          { id: "waiting", label: "Waiting for customer" },
          { id: "resolved", label: "Resolved" },
          { id: "all", label: "All" },
        ]}
        rows={tickets.map((t) => ({
          id: t.id,
          title: t.subject,
          from: [t.customer, t.email].filter(Boolean).join(", "),
          about: [t.number, t.category, t.orderId && `Order ${t.orderId}`].filter(Boolean).join(", "),
          date: t.date,
          tab: t.state,
          badge: BADGES[t.state],
        }))}
        onOpen={setOpenId}
      />
      {open ? <TicketDialog key={open.id} ticket={open} onClose={() => setOpenId(null)} /> : null}
    </>
  );
}
