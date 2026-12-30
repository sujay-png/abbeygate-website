"use client";

import React, { useState } from "react";
import { Button, Dialog, ErrorText } from "@/components/ui";
import { messageOf } from "@/lib/api-client";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
}

export function ConfirmModal({ options, onClose }: { options: ConfirmOptions; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true);
    setError("");
    try {
      await options.onConfirm();
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={options.title}
      width="max-w-md"
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant={options.danger ? "danger" : "primary"} disabled={busy} onClick={() => void run()}>
            {busy ? "Please wait…" : options.confirmLabel}
          </Button>
        </>
      }
    >
      <p>{options.message}</p>
      <ErrorText>{error}</ErrorText>
    </Dialog>
  );
}
