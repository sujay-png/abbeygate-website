"use client";

import React from "react";
import { Badge, Button, Card, Empty } from "@/components/ui";
import { useAdminStore } from "@/context/AdminStoreContext";
import { ACTIVE_ORDER_SLUGS, formatOrderStatus, getOrderStatusTone } from "@/data/order-statuses";
import type { ProductTab } from "@/features/inventory/ManageProductsView";
import { formatGBP, getStockMeta } from "@/lib/format";

export function OverviewView({
  onOrders,
  onProducts,
  onImport,
  onAddProduct,
  onNewCoupon,
}: {
  onOrders: () => void;
  onProducts: (tab: ProductTab) => void;
  onImport: () => void;
  onAddProduct: () => void;
  onNewCoupon: () => void;
}) {
  const { state } = useAdminStore();
  const products = state.products.filter((p) => p.status !== "trash");
  const count = (key: string) => products.filter((p) => getStockMeta(p).key === key).length;
  const active = state.orders.filter((o) => ACTIVE_ORDER_SLUGS.has(o.status)).length;

  const figures = [
    { label: "Orders in progress", value: active, go: onOrders },
    { label: "Products live", value: products.filter((p) => p.status === "publish").length, go: () => onProducts("publish") },
    { label: "Low stock", value: count("low"), go: () => onProducts("low") },
    { label: "Out of stock", value: count("out"), go: () => onProducts("out") },
  ];

  return (
    <>
      <div className="grid grid-cols-2 overflow-hidden rounded-sm border border-brand-line bg-brand-line gap-px lg:grid-cols-4">
        {figures.map((f) => (
          <button
            key={f.label}
            type="button"
            onClick={f.go}
            className="bg-white px-6 py-5 text-left transition-colors hover:bg-brand-tint focus-visible:-outline-offset-2"
          >
            <span className="block text-brand-grey">{f.label}</span>
            <strong className="mt-1 block text-[34px] leading-none text-brand-primary-dark tabular-nums">{f.value}</strong>
          </button>
        ))}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <div className="flex items-center justify-between gap-4 border-b border-brand-line px-6 py-3">
            <h2 className="text-xl">Latest orders</h2>
            <Button variant="plain" className="-mr-4" onClick={onOrders}>
              All orders
            </Button>
          </div>
          {state.orders.length === 0 ? (
            <Empty>No orders yet.</Empty>
          ) : (
            <ul className="divide-y divide-brand-line">
              {state.orders.slice(0, 6).map((o) => (
                <li key={o.wpId} className="grid grid-cols-[1fr_auto] items-center gap-x-5 gap-y-1 px-6 py-3.5 sm:grid-cols-[1fr_auto_110px]">
                  <div className="min-w-0">
                    <strong className="block truncate text-brand-primary-dark">{o.customer}</strong>
                    <span className="text-sm text-brand-grey">
                      Order {o.id}, {o.date}
                    </span>
                  </div>
                  <Badge tone={getOrderStatusTone(o.status)}>{formatOrderStatus(o.status, state.orderStatuses)}</Badge>
                  <strong className="tabular-nums sm:text-right">{formatGBP(o.total)}</strong>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <section className="rounded-sm bg-brand-soft p-6">
          <h2 className="text-xl">Update stock</h2>
          <p className="mt-2 mb-5">
            Upload your weekly spreadsheet. You will see every change before anything is saved, and only stock is updated.
          </p>
          <Button variant="primary" onClick={onImport}>
            Upload spreadsheet
          </Button>
          <div className="mt-6 flex flex-wrap gap-3 border-t border-brand-primary-dark/15 pt-5">
            <Button onClick={onAddProduct}>Add product</Button>
            <Button onClick={onNewCoupon}>New coupon</Button>
          </div>
        </section>
      </div>
    </>
  );
}
