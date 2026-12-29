"use client";

import React, { useMemo, useState } from "react";
import { Copy } from "lucide-react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { formatGBP } from "@/data/seed";
import { formatOrderStatus, getOrderStatusTone } from "@/data/order-statuses";
import { Badge, Card } from "@/components/ui/Primitives";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import type { Order } from "@/types/admin";

export function OrdersView() {
  const { state, setState, orderStatuses, isLive, notify, confirmAction } =
    useAdminStore();
  const [filter, setFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [carrier, setCarrier] = useState("Royal Mail");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [status, setStatus] = useState<string>("shipped-tracking");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.orders.filter((o) => {
      if (filter !== "all" && o.status !== filter) return false;
      if (
        q &&
        !`${o.id} ${o.customer} ${o.trackingNumber} ${o.status}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [state.orders, filter, search]);

  const {
    page,
    setPage,
    pageSize,
    setPageSize,
    totalItems,
    pageItems,
  } = usePagination(filtered, 10);

  const openTrack = (o: Order) => {
    setEditingOrder(o);
    setCarrier(o.carrier || "Royal Mail");
    setTrackingNumber(o.trackingNumber || "");
    const hasShipped = orderStatuses.some((s) => s.slug === "shipped-tracking");
    setStatus(
      (o.status === "with-sales" || o.status === "awaiting-despatch") && hasShipped
        ? "shipped-tracking"
        : o.status,
    );
  };

  const persistOrderUpdate = async (
    order: Order,
    payload: { status: string; carrier?: string; trackingNumber?: string },
  ) => {
    if (isLive && order.wpId) {
      const res = await fetch(`/api/orders/${order.wpId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Failed to update order in WordPress.");
    }
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === order.id
          ? {
              ...o,
              status: payload.status,
              carrier:
                payload.trackingNumber !== undefined
                  ? payload.carrier || o.carrier
                  : o.carrier,
              trackingNumber:
                payload.trackingNumber !== undefined
                  ? payload.trackingNumber
                  : o.trackingNumber,
              shippedDate:
                payload.trackingNumber !== undefined && payload.trackingNumber
                  ? "Today"
                  : o.shippedDate,
            }
          : o,
      ),
    }));
  };

  const handleSaveTracking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    const orderRef = editingOrder;
    const nextStatus = status;
    const nextCarrier = carrier;
    const nextTrack = trackingNumber.trim();
    setEditingOrder(null);

    confirmAction({
      title: "Update Order?",
      message: `Save changes for Order #${orderRef.id} and set status to "${formatOrderStatus(nextStatus, orderStatuses)}"?`,
      confirmLabel: "Save Update",
      onConfirm: async () => {
        await persistOrderUpdate(orderRef, {
          status: nextStatus,
          carrier: nextCarrier,
          trackingNumber: nextTrack,
        });
        notify(`Order #${orderRef.id} updated.`);
      },
    });
  };

  const handleInlineStatus = (order: Order, nextSlug: string) => {
    if (nextSlug === order.status) return;
    confirmAction({
      title: "Change Order Status?",
      message: `Move Order #${order.id} (${order.customer}) from "${formatOrderStatus(order.status, orderStatuses)}" to "${formatOrderStatus(nextSlug, orderStatuses)}"?`,
      confirmLabel: "Change Status",
      onConfirm: async () => {
        await persistOrderUpdate(order, { status: nextSlug });
        notify(`Order #${order.id} updated.`);
      },
    });
  };

  return (
    <>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#dad5cc] bg-[#faf9f6] px-4 py-3">
          <select
            aria-label="Filter by order status"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-9 min-w-[210px] rounded-[5px] border border-[#d4cfc7] bg-white px-3 text-sm text-brand-primary-dark outline-none focus:border-brand-primary"
          >
            <option value="all">All statuses ({state.orders.length})</option>
            {orderStatuses.map((s) => {
              const count =
                isLive && typeof s.total === "number"
                  ? s.total
                  : state.orders.filter((o) => o.status === s.slug).length;
              return (
                <option key={s.slug} value={s.slug}>
                  {s.name} ({count})
                </option>
              );
            })}
          </select>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer, tracking..."
            className="h-9 min-w-[230px] rounded-[5px] border border-[#d4cfc7] bg-white px-3 text-sm outline-none focus:border-brand-primary"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#dad5cc] bg-white text-left text-[11px] uppercase tracking-wider text-brand-grey">
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Tracking</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eee9e2]">
              {pageItems.map((o) => (
                <tr key={o.id} className="hover:bg-brand-tint/35">
                  <td className="px-4 py-3">
                    <strong className="text-brand-primary-dark">#{o.id}</strong>
                    <div className="text-xs text-brand-grey">{o.date}</div>
                  </td>
                  <td className="px-4 py-3">
                    <strong className="text-brand-primary-dark">{o.customer}</strong>
                    <div className="text-xs text-brand-grey">{o.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <strong>{formatGBP(o.total)}</strong>
                    <div className="text-xs text-brand-grey">{o.items} items</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <Badge tone={getOrderStatusTone(o.status)}>
                        {formatOrderStatus(o.status, orderStatuses)}
                      </Badge>
                      <select
                        aria-label={`Change status for order ${o.id}`}
                        value={o.status}
                        onChange={(e) => handleInlineStatus(o, e.target.value)}
                        className="h-7 rounded-[4px] border border-[#d4cfc7] bg-white px-2 text-[11.5px] text-brand-grey outline-none focus:border-brand-primary"
                      >
                        {orderStatuses.map((s) => (
                          <option key={s.slug} value={s.slug}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {o.trackingNumber ? (
                      <div>
                        <code className="rounded-[4px] border border-dashed border-brand-gold bg-brand-cream px-2 py-0.5 text-xs font-bold text-brand-primary-dark">
                          {o.trackingNumber}
                        </code>
                        <div className="mt-0.5 text-xs text-brand-grey">
                          {o.carrier}
                          {o.shippedDate ? ` · ${o.shippedDate}` : ""}
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-brand-grey">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {o.trackingNumber ? (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(o.trackingNumber).catch(() => {});
                            notify(`Copied "${o.trackingNumber}"`);
                          }}
                          title="Copy tracking"
                          className="rounded-[5px] border border-[#d4cfc7] p-2 text-brand-primary-dark hover:bg-brand-tint"
                        >
                          <Copy size={14} />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => openTrack(o)}
                        className="rounded-[5px] bg-brand-gold px-3 py-1.5 text-xs font-bold text-brand-primary-dark hover:bg-[#c19f3e]"
                      >
                        {o.trackingNumber ? "Edit Tracking" : "Add Tracking"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-brand-grey">
              No orders found.
            </div>
          ) : null}
        </div>
        <Pagination
          page={page}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          pageSizeOptions={[10, 25, 50]}
        />
      </Card>

      {editingOrder ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-brand-body/50 p-4">
          <form
            onSubmit={handleSaveTracking}
            className="w-full max-w-md rounded-[6px] border border-[#dad5cc] bg-white p-6 shadow-xl"
          >
            <h3 className="text-lg font-bold text-brand-primary-dark">
              Order #{editingOrder.id}
            </h3>
            <div className="mt-4 flex flex-col gap-3">
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Courier
                <select
                  value={carrier}
                  onChange={(e) => setCarrier(e.target.value)}
                  className="h-10 rounded-[5px] border border-[#d4cfc7] px-3 text-sm font-normal outline-none focus:border-brand-primary"
                >
                  <option>Royal Mail</option>
                  <option>DPD</option>
                  <option>DHL</option>
                  <option>Evri</option>
                  <option>Dedicated Courier</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Tracking Number
                <input
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="DPD-98431207"
                  className="h-10 rounded-[5px] border border-[#d4cfc7] px-3 text-sm font-normal outline-none focus:border-brand-primary"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
                Status
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="h-10 rounded-[5px] border border-[#d4cfc7] px-3 text-sm font-normal outline-none focus:border-brand-primary"
                >
                  {orderStatuses.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="h-9 rounded-[5px] border border-[#d4cfc7] px-4 text-sm font-bold text-brand-primary-dark hover:bg-brand-cream"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 rounded-[5px] bg-brand-gold px-4 text-sm font-bold text-brand-primary-dark hover:bg-[#c19f3e]"
              >
                Continue
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
