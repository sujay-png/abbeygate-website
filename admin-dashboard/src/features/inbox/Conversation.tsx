"use client";

import React, { useState } from "react";
import { Button, Dialog, ErrorText, Field, inputClass } from "@/components/ui";
import { messageOf } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";

export type Message = { id: string; fromStaff: boolean; author: string; message: string; date: string };

/** One enquiry or ticket: what was said, and a box to answer it. */
export function Conversation({
  title,
  email,
  about,
  messages,
  loading = false,
  loadError = "",
  done,
  doneLabel,
  reopenLabel,
  extra,
  onReply,
  onSetDone,
  onClose,
}: {
  title: string;
  email: string;
  about: React.ReactNode;
  messages: Message[];
  loading?: boolean;
  loadError?: string;
  done: boolean;
  doneLabel: string;
  reopenLabel: string;
  /** Sits above the send button, such as a "mark as resolved" tick box. */
  extra?: React.ReactNode;
  onReply: (message: string) => Promise<void>;
  onSetDone: (done: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      side
      title={title}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <Button className="mr-auto" disabled={busy} onClick={() => void run(() => onSetDone(!done))}>
            {done ? reopenLabel : doneLabel}
          </Button>
          <Button disabled={busy} onClick={onClose}>
            Close
          </Button>
          <Button
            variant="primary"
            disabled={busy || !email || reply.trim() === ""}
            onClick={() => void run(() => onReply(reply.trim()))}
          >
            {busy ? "Sending…" : "Send reply"}
          </Button>
        </>
      }
    >
      {about}
      {loading ? <p role="status" className="text-brand-grey">Loading the conversation…</p> : null}
      <ErrorText>{loadError}</ErrorText>
      <ol className="flex flex-col gap-3">
        {messages.map((m) => (
          <li
            key={m.id}
            className={`rounded-sm border px-4 py-3 ${
              m.fromStaff ? "ml-8 border-brand-primary bg-brand-tint" : "mr-8 border-brand-line bg-brand-page"
            }`}
          >
            <div className="mb-1 flex flex-wrap justify-between gap-x-4 text-sm text-brand-grey">
              <strong className="text-brand-primary-dark">{m.fromStaff ? "Abbeygate" : m.author}</strong>
              <span>{formatDateTime(m.date)}</span>
            </div>
            <p className="break-words whitespace-pre-line">{m.message}</p>
          </li>
        ))}
      </ol>
      <Field label="Your reply" hint={email ? `This is emailed to ${email}.` : "There is no email address to reply to."}>
        <textarea
          rows={6}
          value={reply}
          disabled={!email}
          onChange={(e) => setReply(e.target.value)}
          className={`${inputClass} py-2.5`}
        />
      </Field>
      {extra}
      <ErrorText>{error}</ErrorText>
    </Dialog>
  );
}
