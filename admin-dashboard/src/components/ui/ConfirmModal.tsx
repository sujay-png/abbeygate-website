"use client";

import React from "react";

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "primary" | "danger";
  onConfirm: () => void | Promise<void>;
}

export function ConfirmModal({
  options,
  busy,
  onCancel,
  onConfirm,
}: {
  options: ConfirmOptions | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!options) return null;

  const isDanger = options.tone === "danger";

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-brand-body/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-[420px] rounded-[6px] border border-[#dad5cc] bg-white p-6 shadow-[0_16px_40px_rgba(29,21,32,0.2)]">
        <h3
          id="confirm-modal-title"
          className="text-lg font-bold text-brand-primary-dark"
        >
          {options.title}
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-brand-grey">
          {options.message}
        </p>

        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="h-9 rounded-[5px] border border-[#cfc9be] bg-white px-4 text-sm font-bold text-brand-primary-dark transition hover:bg-brand-cream disabled:opacity-50"
          >
            {options.cancelLabel || "Cancel"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`h-9 rounded-[5px] px-4 text-sm font-bold transition disabled:opacity-60 ${
              isDanger
                ? "bg-[#a42b2b] text-white hover:bg-[#8c2222]"
                : "bg-brand-gold text-brand-primary-dark hover:bg-[#c19f3e]"
            }`}
          >
            {busy ? "Working..." : options.confirmLabel || "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}
