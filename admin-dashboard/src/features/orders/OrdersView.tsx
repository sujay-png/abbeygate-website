"use client";

import React, { useState } from "react";
import { Badge, Button, Card, Dialog, Empty, ErrorText, Field, SearchBox, Tabs, inputClass, tdClass, thClass } from "@/components/ui";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import { useAdminStore } from "@/context/AdminStoreContext";
import { ACTIVE_ORDER_SLUGS, formatOrderStatus, getOrderStatusTone } from "@/data/order-statuses";
import { api, messageOf } from "@/lib/api-client";
import { formatGBP } from "@/lib/format";
import type { Order } from "@/types/admin";

/** The courier set up in the store's Shipment Tracking plugin, which builds the tracking link itself. */
const APC = "APC UK";

function OrderDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const { state, setState, notify } = useAdminStore();
  const [status, setStatus] = useState(order.status);
  const [courier, setCourier] = useState(order.carrier && order.carrier !== APC ? "other" : APC);
  const [courierName, setCourierName] = useState(order.carrier !== APC ? order.carrier : "");
  const [number, setNumber] = useState(order.trackingNumber);
  const [link, setLink] = useState(order.trackingLink);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const carrier = courier === APC ? APC : courierName.trim();
    const trackingChanged =
      number.trim() !== order.trackingNumber ||
      (number.trim() !== "" && (carrier !== order.carrier || (courier !== APC && link.trim() !== order.trackingLink)));
    if (!trackingChanged && status === order.status) return onClose();
    setBusy(true);
    setError("");
    try {
      const saved = await api<Order>(`/api/orders/${order.wpId}`, "PUT", {
        ...(status !== order.status && { status }),
        ...(trackingChanged && { tracking: { carrier, number, link, replaces: order.trackingId } }),
      });
      setState((prev) => ({ ...prev, orders: prev.orders.map((o) => (o.wpId === saved.wpId ? saved : o)) }));
      notify(`Order ${order.id} updated.`);
      onClose();
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={`Order ${order.id}`}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="order-form" variant="primary" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </Button>
        </>
      }
    >
      <p>
        <strong className="text-brand-primary-dark">{order.customer}</strong>
        <span className="block text-brand-grey">
          {order.items} {order.items === 1 ? "item" : "items"}, {formatGBP(order.total)}, placed {order.date}
        </span>
      </p>
      <form id="order-form" onSubmit={(e) => void save(e)} className="grid gap-5 sm:grid-cols-2">
        <Field label="Status" hint="Changing this may send the customer an email." className="sm:col-span-2">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
            {state.orderStatuses.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Courier">
          <select value={courier} onChange={(e) => setCourier(e.target.value)} className={inputClass}>
            <option value={APC}>APC</option>
            <option value="other">Another courier</option>
          </select>
        </Field>
        <Field label="Tracking number">
          <input value={number} onChange={(e) => setNumber(e.target.value)} className={inputClass} />
        </Field>
        {courier === "other" ? (
          <>
            <Field label="Courier name">
              <input
                value={courierName}
                onChange={(e) => setCourierName(e.target.value)}
                placeholder="Royal Mail"
                className={inputClass}
              />
            </Field>
            <Field label="Tracking link (optional)">
              <input
                type="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://"
                className={inputClass}
              />
            </Field>
          </>
        ) : null}
      </form>
      <ErrorText>{error}</ErrorText>
    </Dialog>
  );
}

type OrderTab = "active" | "all";

export function OrdersView() {
  const { state } = useAdminStore();
  const [tab, setTab] = useState<OrderTab>("all");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Order | null>(null);

  const active = state.orders.filter((o) => ACTIVE_ORDER_SLUGS.has(o.status));
  const q = search.trim().toLowerCase();
  const filtered = (tab === "active" ? active : state.orders).filter(
    (o) =>
      (!status || o.status === status) &&
      (!q || `${o.id} ${o.customer} ${o.email} ${o.trackingNumber}`.toLowerCase().includes(q)),
  );
  const pager = usePagination(filtered);
  const used = new Set(state.orders.map((o) => o.status));

  return (
    <Card>
      <Tabs
        label="Show orders"
        value={tab}
        onChange={(id) => {
          setTab(id);
          pager.setPage(1);
        }}
        tabs={[
          { id: "all", label: "All orders", count: state.orders.length },
          { id: "active", label: "In progress", count: active.length },
        ]}
      />
      <div className="flex flex-wrap items-center gap-3 border-b border-brand-line px-5 py-4">
        <SearchBox label="Search order or customer" value={search} onChange={setSearch} />
        <select
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className={`${inputClass} sm:w-56`}
        >
          <option value="">Any status</option>
          {state.orderStatuses
            .filter((s) => used.has(s.slug))
            .map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
        </select>
      </div>
      {filtered.length === 0 ? (
        <Empty>{state.orders.length === 0 ? "No orders yet." : "No orders match."}</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-brand-line">
              <tr>
                <th className={thClass}>Order</th>
                <th className={thClass}>Customer</th>
                <th className={`${thClass} text-right!`}>Total</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Tracking</th>
                <th className={thClass}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-line">
              {pager.pageItems.map((o) => (
                <tr key={o.wpId} className="hover:bg-brand-page">
                  <td className={`${tdClass} whitespace-nowrap`}>
                    <strong className="text-brand-primary-dark">{o.id}</strong>
                    <div className="text-sm text-brand-grey">{o.date}</div>
                  </td>
                  <td className={tdClass}>
                    <strong className="text-brand-primary-dark">{o.customer}</strong>
                    <div className="text-sm text-brand-grey">{o.email}</div>
                  </td>
                  <td className={`${tdClass} text-right whitespace-nowrap tabular-nums`}>
                    <strong>{formatGBP(o.total)}</strong>
                    <div className="text-sm text-brand-grey">
                      {o.items} {o.items === 1 ? "item" : "items"}
                    </div>
                  </td>
                  <td className={tdClass}>
                    <Badge tone={getOrderStatusTone(o.status)}>{formatOrderStatus(o.status, state.orderStatuses)}</Badge>
                  </td>
                  <td className={`${tdClass} whitespace-nowrap`}>
                    {o.trackingNumber ? (
                      <>
                        {o.trackingNumber}
                        <div className="text-sm text-brand-grey">{o.carrier === APC ? "APC" : o.carrier}</div>
                      </>
                    ) : (
                      <span className="text-brand-grey">Not added</span>
                    )}
                  </td>
                  <td className={`${tdClass} text-right`}>
                    <Button onClick={() => setEditing(o)}>Update</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination pager={pager} noun="orders" />
      {editing ? <OrderDialog order={editing} onClose={() => setEditing(null)} /> : null}
    </Card>
  );
}
