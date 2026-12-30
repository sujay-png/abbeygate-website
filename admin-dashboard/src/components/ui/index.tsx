"use client";

import React, { useEffect, useId, useRef } from "react";
import { Search, X } from "lucide-react";

type ButtonVariant = "primary" | "outline" | "plain" | "danger";

const BUTTONS: Record<ButtonVariant, string> = {
  primary: "border-brand-primary bg-brand-primary text-white hover:bg-brand-primary-dark",
  outline: "border-brand-field bg-white text-brand-primary-dark hover:border-brand-primary hover:bg-brand-tint",
  plain: "border-transparent text-brand-primary underline-offset-4 hover:underline",
  danger: "border-brand-outlet bg-white text-brand-outlet hover:bg-brand-outlet hover:text-white",
};

export function Button({
  variant = "outline",
  className = "",
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-sm border px-4 py-1.5 text-[15px] font-bold whitespace-nowrap transition-colors disabled:opacity-50 ${BUTTONS[variant]} ${className}`}
      {...props}
    />
  );
}

export const inputClass =
  "min-h-11 w-full rounded-sm border border-brand-field bg-white px-3 text-base font-normal text-brand-body placeholder:text-brand-grey focus:border-brand-primary";

export function Field({
  label,
  hint,
  children,
  className = "",
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-[15px] font-bold text-brand-primary-dark">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-sm text-brand-grey">{hint}</span> : null}
    </label>
  );
}

export function SearchBox({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="relative w-full sm:w-72">
      <Search size={17} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-brand-grey" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} pl-10`}
      />
    </div>
  );
}

type BadgeTone = "success" | "warning" | "danger" | "teal" | "neutral";

const TONES: Record<BadgeTone, string> = {
  success: "bg-[#e2f1e6] text-[#1c5a35]",
  warning: "bg-[#faeecb] text-[#6b4a00]",
  danger: "bg-[#fae5e5] text-[#8e1f27]",
  teal: "bg-brand-tint text-brand-accent",
  neutral: "bg-[#efeae0] text-[#4d4a50]",
};

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: BadgeTone }) {
  return (
    <span className={`inline-flex rounded-sm px-2 pt-1 pb-0.5 text-[13px] leading-tight font-bold whitespace-nowrap ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-sm border border-brand-line bg-white ${className}`}>{children}</section>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-6 py-14 text-center text-brand-grey">{children}</div>;
}

export function ErrorText({ children }: { children: React.ReactNode }) {
  return children ? (
    <p role="alert" className="rounded-sm bg-[#fae5e5] px-3 py-2 text-[15px] font-bold text-[#8e1f27]">
      {children}
    </p>
  ) : null;
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  label,
}: {
  tabs: Array<{ id: T; label: string; count?: number }>;
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-6 overflow-x-auto overflow-y-hidden border-b border-brand-line px-5">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-pressed={value === t.id}
          onClick={() => onChange(t.id)}
          className={`flex min-h-12 shrink-0 items-center gap-1.5 border-b-[3px] text-[15px] whitespace-nowrap transition-colors ${
            value === t.id
              ? "border-brand-primary font-bold text-brand-primary-dark"
              : "border-transparent text-brand-grey hover:text-brand-primary-dark"
          }`}
        >
          {t.label}
          {t.count !== undefined ? <span className="text-sm tabular-nums opacity-75">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** A native modal dialog, which traps focus and closes on Escape. */
export function Dialog({
  title,
  onClose,
  children,
  footer,
  side = false,
  width = "max-w-lg",
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  /** Slides in from the right at full height, for long forms. */
  side?: boolean;
  width?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // Starts screen readers at the title, not the close button.
    dialog?.querySelector("h2")?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // A nested file picker also fires "cancel", which bubbles in React.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      className={
        side
          ? "m-0 ml-auto h-dvh max-h-none w-full max-w-[600px] bg-white"
          : `m-auto max-h-[92dvh] w-[calc(100%-2rem)] ${width} rounded-sm bg-white`
      }
    >
      <div className={`flex flex-col ${side ? "h-full" : "max-h-[92dvh]"}`}>
        <header className="flex items-center justify-between gap-4 border-b border-brand-line px-6 py-4">
          <h2 id={titleId} tabIndex={-1} className="text-xl outline-none!">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 grid size-10 place-items-center rounded-sm text-brand-grey hover:bg-brand-tint hover:text-brand-primary-dark">
            <X size={20} />
          </button>
        </header>
        <div className="relative flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">{children}</div>
        <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-brand-line bg-brand-page px-6 py-4">
          {footer}
        </footer>
      </div>
    </dialog>
  );
}

export const thClass = "px-5 py-3 text-left text-sm font-bold text-brand-grey whitespace-nowrap";
export const tdClass = "px-5 py-3.5 align-middle";
