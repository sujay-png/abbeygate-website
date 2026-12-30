"use client";

import React, { useState } from "react";
import { Copy } from "lucide-react";
import { Badge, Button, Card, Dialog, Empty, ErrorText, Field, inputClass, tdClass, thClass } from "@/components/ui";
import { useAdminStore } from "@/context/AdminStoreContext";
import { api, messageOf } from "@/lib/api-client";
import { checkCoupon, type CouponInput } from "@/lib/coupon";
import { formatGBP } from "@/lib/format";
import type { Coupon } from "@/types/admin";

const STATES = {
  active: { label: "Active", tone: "success" },
  ended: { label: "Ended", tone: "neutral" },
  "used-up": { label: "Fully used", tone: "warning" },
} as const;

const showDate = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const localDate = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const discountText = (c: Pick<Coupon, "type" | "value">) =>
  c.type === "percent" ? `${c.value}% off` : `${formatGBP(c.value)} off`;

const toInput = ({ code, type, value, minSpend, usageLimit, expiry }: Coupon): CouponInput => ({
  code,
  type,
  value,
  minSpend,
  usageLimit,
  expiry,
});

export function CouponDialog({ coupon, onClose }: { coupon: Coupon | null; onClose: () => void }) {
  const { setState, notify } = useAdminStore();
  const [code, setCode] = useState(coupon?.code ?? "");
  const [type, setType] = useState<CouponInput["type"]>(coupon?.type ?? "percent");
  const [value, setValue] = useState(coupon ? String(coupon.value) : "");
  const [minSpend, setMinSpend] = useState(coupon?.minSpend ? String(coupon.minSpend) : "");
  const [usageLimit, setUsageLimit] = useState(coupon?.usageLimit ? String(coupon.usageLimit) : "");
  const [expiry, setExpiry] = useState(coupon?.expiry ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const input: CouponInput = {
      code: code.trim().toUpperCase(),
      type,
      value: Number(value),
      minSpend: Number(minSpend || 0),
      usageLimit: Number(usageLimit || 0),
      expiry,
    };
    const problem = checkCoupon(input);
    if (problem) return setError(problem);
    setBusy(true);
    setError("");
    try {
      const saved = coupon
        ? await api<Coupon>(`/api/coupons/${coupon.id}`, "PUT", input)
        : await api<Coupon>("/api/coupons", "POST", input);
      setState((prev) => ({
        ...prev,
        coupons: coupon ? prev.coupons.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev.coupons],
      }));
      notify(coupon ? `${saved.code} saved.` : `${saved.code} is ready to use at checkout.`);
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={coupon ? "Edit coupon" : "New coupon"}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="coupon-form" variant="primary" disabled={busy}>
            {busy ? "Saving…" : coupon ? "Save changes" : "Create coupon"}
          </Button>
        </>
      }
    >
      <form id="coupon-form" noValidate onSubmit={(e) => void save(e)} className="grid gap-5 sm:grid-cols-2">
        <Field label="Code" hint="What the customer types at checkout." className="sm:col-span-2">
          <input
            value={code}
            maxLength={50}
            placeholder="SPRING15"
            autoCapitalize="characters"
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/\s/g, ""))}
            className={inputClass}
          />
        </Field>
        <Field label="Discount type">
          <select value={type} onChange={(e) => setType(e.target.value as CouponInput["type"])} className={inputClass}>
            <option value="percent">Percentage off</option>
            <option value="fixed">Amount off (£)</option>
          </select>
        </Field>
        <Field label={type === "percent" ? "Percentage" : "Amount (£)"}>
          <input inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Minimum spend (£)" hint="Goods only, ex VAT. Blank for none.">
          <input inputMode="decimal" value={minSpend} onChange={(e) => setMinSpend(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Total number of uses" hint="Across all customers. Blank for no limit.">
          <input
            inputMode="numeric"
            value={usageLimit}
            onChange={(e) => setUsageLimit(e.target.value.replace(/\D/g, ""))}
            className={inputClass}
          />
        </Field>
        <Field label="Last day" hint="Works until the end of this day. Blank for no end date." className="sm:col-span-2">
          <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className={inputClass} />
        </Field>
      </form>
      <ErrorText>{error}</ErrorText>
    </Dialog>
  );
}

export function CouponsView({ onEdit }: { onEdit: (coupon: Coupon) => void }) {
  const { state, setState, notify, confirmAction } = useAdminStore();

  const end = (c: Coupon) =>
    confirmAction({
      title: `End ${c.code}?`,
      message: "Customers will not be able to use it from now on. To bring it back, edit it and choose a new last day.",
      confirmLabel: "End coupon",
      onConfirm: async () => {
        const saved = await api<Coupon>(`/api/coupons/${c.id}`, "PUT", { ...toInput(c), expiry: localDate(-1) });
        setState((prev) => ({ ...prev, coupons: prev.coupons.map((x) => (x.id === c.id ? saved : x)) }));
        notify(`${c.code} has ended.`);
      },
    });

  const remove = (c: Coupon) =>
    confirmAction({
      title: `Delete ${c.code}?`,
      message: "This cannot be undone. Orders that already used it are not affected.",
      confirmLabel: "Delete coupon",
      danger: true,
      onConfirm: async () => {
        await api(`/api/coupons/${c.id}`, "DELETE");
        setState((prev) => ({ ...prev, coupons: prev.coupons.filter((x) => x.id !== c.id) }));
        notify(`${c.code} deleted.`);
      },
    });

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      notify(`${code} copied.`);
    } catch {
      notify("Could not copy. Select the code instead.");
    }
  };

  return (
    <Card>
      {state.coupons.length === 0 ? (
        <Empty>No coupons yet. Create one to offer customers a discount.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-brand-line">
              <tr>
                <th className={thClass}>Code</th>
                <th className={thClass}>Discount</th>
                <th className={thClass}>Used</th>
                <th className={thClass}>Last day</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-line">
              {state.coupons.map((c) => (
                <tr key={c.id} className="hover:bg-brand-page">
                  <td className={tdClass}>
                    <button
                      type="button"
                      onClick={() => void copy(c.code)}
                      title="Copy code"
                      className="inline-flex min-h-9 items-center gap-2 font-bold tracking-wide text-brand-primary-dark hover:text-brand-primary"
                    >
                      {c.code} <Copy size={14} aria-label="Copy" />
                    </button>
                  </td>
                  <td className={`${tdClass} whitespace-nowrap`}>
                    <strong>{discountText(c)}</strong>
                    {c.minSpend > 0 ? (
                      <div className="text-sm text-brand-grey">Over {formatGBP(c.minSpend)}</div>
                    ) : null}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap tabular-nums`}>
                    {c.usedCount}
                    {c.usageLimit > 0 ? ` of ${c.usageLimit}` : ""}
                  </td>
                  <td className={`${tdClass} whitespace-nowrap`}>{c.expiry ? showDate(c.expiry) : "No end date"}</td>
                  <td className={tdClass}>
                    <Badge tone={STATES[c.state].tone}>{STATES[c.state].label}</Badge>
                  </td>
                  <td className={tdClass}>
                    <div className="flex justify-end gap-2">
                      <Button onClick={() => onEdit(c)}>Edit</Button>
                      {c.state === "active" ? <Button onClick={() => end(c)}>End now</Button> : null}
                      <Button variant="danger" onClick={() => remove(c)}>
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
