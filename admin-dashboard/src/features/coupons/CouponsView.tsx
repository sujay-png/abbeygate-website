"use client";

import React, { useMemo, useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { formatGBP } from "@/data/seed";
import { Badge, Card } from "@/components/ui/Primitives";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import type { CouponAssignType, CouponType } from "@/types/admin";

export function CouponsView() {
  const { state, setState, isLive, notify, confirmAction } = useAdminStore();
  const [search, setSearch] = useState("");
  const [code, setCode] = useState("");
  const [type, setType] = useState<CouponType>("percent");
  const [value, setValue] = useState("");
  const [minSpend, setMinSpend] = useState("0");
  const [usageLimit, setUsageLimit] = useState("50");
  const [assignType, setAssignType] = useState<CouponAssignType>("all");
  const [assignCategory, setAssignCategory] = useState(
    state.categories[0]?.name || "",
  );
  const [assignEmail, setAssignEmail] = useState("");
  const [expiry, setExpiry] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.coupons.filter(
      (c) => !q || `${c.code} ${c.assignTarget}`.toLowerCase().includes(q),
    );
  }, [state.coupons, search]);

  const pager = usePagination(filtered, 10);

  const generateCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const rand = Array.from(
      { length: 5 },
      () => chars[Math.floor(Math.random() * chars.length)],
    ).join("");
    setCode(`ABBEY-${rand}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const numVal = Number(value);
    if (!cleanCode || !Number.isFinite(numVal) || numVal <= 0) {
      notify("Enter a coupon code and discount value.");
      return;
    }

    const catObj = state.categories.find((c) => c.name === assignCategory);
    const assignTarget =
      assignType === "category"
        ? assignCategory || "Category"
        : assignType === "customer"
          ? assignEmail.trim() || "Customer"
          : "All customers";

    confirmAction({
      title: "Create Coupon?",
      message: `Create coupon "${cleanCode}" (${type === "percent" ? `${numVal}% off` : `${formatGBP(numVal)} off`}) for ${assignTarget}?`,
      confirmLabel: "Create Coupon",
      onConfirm: async () => {
        let newId = `cp-${Date.now()}`;
        if (isLive) {
          const res = await fetch("/api/coupons", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              code: cleanCode,
              type,
              value: numVal,
              minSpend: Number(minSpend || 0),
              usageLimit: Number(usageLimit || 50),
              expiry,
              categoryId: assignType === "category" ? Number(catObj?.id) || undefined : undefined,
              customerEmail: assignType === "customer" ? assignEmail.trim() : undefined,
            }),
          });
          if (!res.ok) throw new Error("Failed to create coupon in WordPress.");
          const created = (await res.json()) as { id?: number };
          if (created.id) newId = String(created.id);
        }

        setState((prev) => ({
          ...prev,
          coupons: [
            {
              id: newId,
              code: cleanCode,
              type,
              value: numVal,
              minSpend: Number(minSpend || 0),
              assignType,
              assignTarget,
              usageLimit: Number(usageLimit || 50),
              usedCount: 0,
              expiry,
              active: true,
            },
            ...prev.coupons,
          ],
        }));

        setCode("");
        setValue("");
        setAssignEmail("");
        setExpiry("");
        notify(`Coupon ${cleanCode} created.`);
      },
    });
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[320px_1fr]">
      <Card className="p-5">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <h2 className="text-[15px] font-bold text-brand-primary-dark">
            New Coupon
          </h2>

          <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
            Code *
            <div className="flex gap-1.5">
              <input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="ABBEY-15"
                className="h-9 min-w-0 flex-1 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal uppercase outline-none focus:border-brand-accent"
              />
              <button
                type="button"
                onClick={generateCode}
                className="shrink-0 rounded-[8px] border border-brand-primary-dark/20 px-3 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
              >
                Generate
              </button>
            </div>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Type
              <select
                value={type}
                onChange={(e) => setType(e.target.value as CouponType)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-2.5 text-sm font-normal outline-none focus:border-brand-accent"
              >
                <option value="percent">% Off</option>
                <option value="fixed">£ Off</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Value *
              <input
                type="number"
                min="1"
                step="0.01"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="15"
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Min Spend (£)
              <input
                type="number"
                min="0"
                value={minSpend}
                onChange={(e) => setMinSpend(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Limit
              <input
                type="number"
                min="1"
                value={usageLimit}
                onChange={(e) => setUsageLimit(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
            Assign To
            <select
              value={assignType}
              onChange={(e) => setAssignType(e.target.value as CouponAssignType)}
              className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-2.5 text-sm font-normal outline-none focus:border-brand-accent"
            >
              <option value="all">All customers</option>
              <option value="category">Specific category</option>
              <option value="customer">Customer email</option>
            </select>
          </label>

          {assignType === "category" ? (
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Category
              <select
                value={assignCategory}
                onChange={(e) => setAssignCategory(e.target.value)}
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-2.5 text-sm font-normal outline-none focus:border-brand-accent"
              >
                {state.categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {assignType === "customer" ? (
            <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
              Customer Email
              <input
                type="email"
                value={assignEmail}
                onChange={(e) => setAssignEmail(e.target.value)}
                placeholder="client@company.co.uk"
                className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
              />
            </label>
          ) : null}

          <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
            Expiry Date
            <input
              type="date"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              className="h-9 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent"
            />
          </label>

          <button
            type="submit"
            className="mt-1 h-9 rounded-[8px] bg-brand-gold text-sm font-bold text-brand-primary-dark hover:bg-[#c19f3e]"
          >
            Save Coupon
          </button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-brand-primary-dark/14 px-4 py-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search coupons..."
            className="h-9 min-w-[200px] rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm outline-none focus:border-brand-accent"
          />
          <span className="text-xs text-brand-grey">{filtered.length} coupons</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-brand-primary-dark/14 bg-[#fbf8f1] text-left text-[11.5px] uppercase tracking-wider text-brand-grey">
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Discount</th>
                <th className="px-4 py-3">Assigned</th>
                <th className="px-4 py-3">Usage</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-primary-dark/10">
              {pager.pageItems.map((c) => (
                <tr key={c.id} className="hover:bg-brand-tint/35">
                  <td className="px-4 py-3">
                    <code className="rounded-[8px] border border-dashed border-brand-gold bg-brand-cream px-2 py-0.5 text-xs font-bold text-brand-primary-dark">
                      {c.code}
                    </code>
                  </td>
                  <td className="px-4 py-3">
                    <strong>
                      {c.type === "percent" ? `${c.value}% off` : `${formatGBP(c.value)} off`}
                    </strong>
                    <div className="text-xs text-brand-grey">Min {formatGBP(c.minSpend)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone="teal">{c.assignTarget}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div>
                      {c.usedCount} / {c.usageLimit || "∞"}
                    </div>
                    {c.expiry ? (
                      <div className="text-xs text-brand-grey">Exp: {c.expiry}</div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={c.active ? "success" : "warning"}>
                      {c.active ? "Active" : "Paused"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(c.code).catch(() => {});
                          notify(`Copied "${c.code}"`);
                        }}
                        title="Copy code"
                        className="rounded-[8px] border border-brand-primary-dark/15 p-1.5 text-brand-primary-dark hover:bg-brand-tint"
                      >
                        <Copy size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmAction({
                            title: c.active ? "Pause Coupon?" : "Enable Coupon?",
                            message: `Are you sure you want to ${c.active ? "pause" : "enable"} coupon "${c.code}"?`,
                            confirmLabel: c.active ? "Pause" : "Enable",
                            onConfirm: async () => {
                              if (isLive) {
                                const res = await fetch(`/api/coupons/${c.id}`, {
                                  method: "PUT",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    status: c.active ? "draft" : "publish",
                                  }),
                                });
                                if (!res.ok) throw new Error("Failed to update coupon.");
                              }
                              setState((prev) => ({
                                ...prev,
                                coupons: prev.coupons.map((x) =>
                                  x.id === c.id ? { ...x, active: !x.active } : x,
                                ),
                              }));
                              notify(c.active ? "Coupon paused." : "Coupon enabled.");
                            },
                          })
                        }
                        className="rounded-[8px] border border-brand-primary-dark/15 px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-brand-tint"
                      >
                        {c.active ? "Pause" : "Enable"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          confirmAction({
                            title: "Delete Coupon?",
                            message: `Permanently delete coupon "${c.code}"?`,
                            confirmLabel: "Delete",
                            tone: "danger",
                            onConfirm: async () => {
                              if (isLive) {
                                const res = await fetch(`/api/coupons/${c.id}`, {
                                  method: "DELETE",
                                });
                                if (!res.ok) throw new Error("Failed to delete coupon.");
                              }
                              setState((prev) => ({
                                ...prev,
                                coupons: prev.coupons.filter((x) => x.id !== c.id),
                              }));
                              notify("Coupon deleted.");
                            },
                          })
                        }
                        title="Delete coupon"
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
              No coupons found.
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
    </div>
  );
}
