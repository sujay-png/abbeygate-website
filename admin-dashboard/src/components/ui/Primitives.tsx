import React from "react";

type BadgeTone = "success" | "warning" | "danger" | "teal" | "neutral";

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: "border border-[#b9dfc9] bg-[#ecf7f0] text-[#145c34]",
  warning: "border border-[#ead49a] bg-[#fdf6e1] text-[#6d4b00]",
  danger: "border border-[#ecc2c2] bg-[#fdf0f0] text-[#922020]",
  teal: "border border-[#c0d7d7] bg-[#eef5f5] text-[#1f4848]",
  neutral: "border border-[#dcd7cf] bg-[#f6f4ef] text-[#2c1433]",
};

export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-[4px] px-2 py-0.5 text-[11px] font-bold tracking-[0.02em] whitespace-nowrap ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[6px] border border-[#dad5cc] bg-white shadow-[0_1px_2px_rgba(29,21,32,0.04)] ${className}`}
    >
      {children}
    </div>
  );
}
