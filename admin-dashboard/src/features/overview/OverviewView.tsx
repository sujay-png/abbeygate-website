"use client";

import React from "react";
import {
  Clock,
  ShoppingBag,
  Package,
  FileEdit,
  Pencil,
  ArrowRight,
} from "lucide-react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { formatGBP, getStockMeta } from "@/data/seed";
import {
  ACTIVE_ORDER_SLUGS,
  formatOrderStatus,
  getOrderStatusTone,
} from "@/data/order-statuses";
import { Badge, Card } from "@/components/ui/Primitives";
import type { AdminView, Product } from "@/types/admin";

export function OverviewView({
  onNavigate,
  onEditProduct,
}: {
  onNavigate: (view: AdminView) => void;
  onEditProduct: (product: Product) => void;
}) {
  const { state, orderStatuses } = useAdminStore();

  const activeOrders = state.orders.filter((o) =>
    ACTIVE_ORDER_SLUGS.has(o.status),
  );
  const allProducts = state.products.filter((p) => p.status !== "trash");
  const draftProducts = state.products.filter((p) => p.status === "draft");

  const stats = [
    {
      label: "Active Orders",
      value: activeOrders.length,
      icon: <Clock size={18} />,
      accent: "border-l-[#c9a63f]",
      valueColor: "text-brand-primary-dark",
      view: "orders" as AdminView,
    },
    {
      label: "Total Orders",
      value: state.orders.length,
      icon: <ShoppingBag size={18} />,
      accent: "border-l-[#275252]",
      valueColor: "text-[#275252]",
      view: "orders" as AdminView,
    },
    {
      label: "Products",
      value: allProducts.length,
      icon: <Package size={18} />,
      accent: "border-l-[#4b2255]",
      valueColor: "text-brand-primary",
      view: "inventory" as AdminView,
    },
    {
      label: "Draft Products",
      value: draftProducts.length,
      icon: <FileEdit size={18} />,
      accent: "border-l-[#9a6b00]",
      valueColor: "text-[#7d5700]",
      view: "inventory" as AdminView,
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Crisp KPI Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => onNavigate(s.view)}
            className={`flex items-center justify-between rounded-[6px] border border-[#dad5cc] border-l-[3px] ${s.accent} bg-white px-5 py-4 text-left shadow-[0_1px_2px_rgba(29,21,32,0.04)] transition hover:border-[#b9b2a7] hover:bg-[#fcfbfa]`}
          >
            <div>
              <span className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-brand-grey">
                {s.label}
              </span>
              <strong className={`mt-1 block text-[30px] leading-none font-bold ${s.valueColor}`}>
                {s.value}
              </strong>
            </div>
            <div className="grid h-10 w-10 place-items-center rounded-[5px] border border-[#e6e1d9] bg-brand-cream text-brand-primary">
              {s.icon}
            </div>
          </button>
        ))}
      </div>

      {/* Recent Orders & Recent Products */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#dad5cc] bg-[#faf9f6] px-5 py-3">
            <h2 className="text-[14px] font-bold uppercase tracking-[0.04em] text-brand-primary-dark">
              Recent Orders
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("orders")}
              className="inline-flex items-center gap-1 text-xs font-bold text-brand-primary hover:underline"
            >
              View All <ArrowRight size={13} />
            </button>
          </div>
          {state.orders.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-brand-grey">
              No orders found.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#e8e3db] bg-white text-left text-[11px] uppercase tracking-wider text-brand-grey">
                    <th className="px-4 py-2.5">Order</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Total</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eee9e2]">
                  {state.orders.slice(0, 6).map((o) => (
                    <tr key={o.id} className="hover:bg-brand-tint/40">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <strong className="text-brand-primary-dark">#{o.id}</strong>
                        <div className="text-[11.5px] text-brand-grey">
                          {o.date || "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="max-w-[175px] truncate font-bold text-brand-primary-dark">
                          {o.customer}
                        </div>
                        <div className="text-[11.5px] text-brand-grey">
                          {o.items} item{o.items === 1 ? "" : "s"}
                          {o.trackingNumber ? ` · ${o.trackingNumber}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold whitespace-nowrap text-brand-primary-dark">
                        {formatGBP(o.total)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Badge tone={getOrderStatusTone(o.status)}>
                          {formatOrderStatus(o.status, orderStatuses)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#dad5cc] bg-[#faf9f6] px-5 py-3">
            <h2 className="text-[14px] font-bold uppercase tracking-[0.04em] text-brand-primary-dark">
              Recent Products
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("inventory")}
              className="inline-flex items-center gap-1 text-xs font-bold text-brand-primary hover:underline"
            >
              View All <ArrowRight size={13} />
            </button>
          </div>
          {allProducts.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-brand-grey">
              No products found.
            </div>
          ) : (
            <div className="divide-y divide-[#eee9e2]">
              {allProducts.slice(0, 6).map((p) => {
                const st = getStockMeta(p);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-brand-tint/40"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[4px] border border-[#dad5cc] bg-brand-cream text-[11px] font-bold text-brand-primary">
                        {p.image ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={p.image}
                            alt={p.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          p.name.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-[13.5px] font-bold text-brand-primary-dark">
                          {p.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-brand-grey">
                          <span className="font-bold text-brand-body">
                            {formatGBP(p.price)}
                          </span>
                          <span>·</span>
                          <Badge tone={st.tone}>{st.label}</Badge>
                          <Badge tone={p.status === "publish" ? "success" : "warning"}>
                            {p.status === "publish" ? "Live" : "Draft"}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEditProduct(p)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-[5px] border border-[#d4cfc7] bg-white px-2.5 py-1.5 text-xs font-bold text-brand-primary-dark hover:border-brand-primary hover:bg-brand-cream"
                    >
                      <Pencil size={12} /> Edit
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
