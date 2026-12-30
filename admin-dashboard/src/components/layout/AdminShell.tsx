"use client";

import React, { useState } from "react";
import { FileText, FolderTree, LayoutDashboard, LifeBuoy, LogOut, Mail, Menu, Package, RefreshCw, Tag, Truck, X } from "lucide-react";
import { Button } from "@/components/ui";
import { useAdminStore } from "@/context/AdminStoreContext";
import { ACTIVE_ORDER_SLUGS } from "@/data/order-statuses";
import { InstallAppButton } from "@/features/app/InstallAppButton";
import { OrderAlertsSwitch } from "@/features/app/OrderAlertsSwitch";
import { disablePush } from "@/lib/push/browser";
import type { AdminView } from "@/types/admin";

export const VIEWS: Array<{ id: AdminView; label: string; icon: typeof Package; intro: string }> = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard, intro: "What needs your attention today." },
  { id: "inventory", label: "Products", icon: Package, intro: "Prices, stock, Outlet and Best Sellers." },
  { id: "orders", label: "Orders", icon: Truck, intro: "Update an order's progress and add tracking." },
  { id: "enquiries", label: "Enquiries", icon: Mail, intro: "Quote requests and messages from the website." },
  { id: "tickets", label: "Support tickets", icon: LifeBuoy, intro: "Questions from customers, with your replies." },
  { id: "coupons", label: "Coupons", icon: Tag, intro: "Discount codes customers can use at checkout." },
  { id: "catalog", label: "Categories", icon: FolderTree, intro: "Product categories and options such as size and colour." },
  { id: "posts", label: "Blog", icon: FileText, intro: "Write and publish articles." },
];

const FOOTER_BUTTON =
  "mx-3 flex min-h-11 items-center gap-3 rounded-sm px-3 text-left text-brand-grey hover:bg-brand-tint hover:text-brand-primary-dark";

export function AdminShell({
  activeView,
  onNavigate,
  actions,
  children,
}: {
  activeView: AdminView;
  onNavigate: (view: AdminView) => void;
  actions: React.ReactNode;
  children: React.ReactNode;
}) {
  const { state, status, refreshing, loadError, unavailable, refresh, toast } = useAdminStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const view = VIEWS.find((v) => v.id === activeView)!;
  const counts: Partial<Record<AdminView, { count: number; label: string }>> = {
    orders: { count: state.orders.filter((o) => ACTIVE_ORDER_SLUGS.has(o.status)).length, label: "in progress" },
    enquiries: { count: state.inbox?.enquiries.filter((e) => !e.done).length ?? 0, label: "to reply" },
    tickets: { count: state.inbox?.tickets.filter((t) => t.state === "to-reply").length ?? 0, label: "to reply" },
  };

  const signOut = async () => {
    await disablePush();
    await fetch("/api/auth/logout", { method: "POST" });
    // Full reload, so no store data is carried across a sign-in change.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  };

  const logo = (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img src="/images/logo/abbeygate-business-logo.png" alt="Abbeygate Business" className="h-11 w-auto object-contain" />
  );

  return (
    <div className="lg:flex">
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-brand-line bg-white px-4 py-2.5 lg:hidden">
        {logo}
        <button
          type="button"
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
          className="grid size-11 place-items-center rounded-sm text-brand-primary-dark hover:bg-brand-tint"
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      <aside
        className={`${menuOpen ? "flex" : "hidden"} flex-col border-brand-line bg-white max-lg:border-b lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:border-r`}
      >
        <div className="hidden px-6 pt-7 pb-8 lg:block">{logo}</div>
        <nav aria-label="Main" className="flex flex-col gap-1 px-3 max-lg:pt-3">
          {VIEWS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={id === activeView ? "page" : undefined}
              onClick={() => {
                onNavigate(id);
                setMenuOpen(false);
              }}
              className={`flex min-h-11 items-center gap-3 rounded-sm px-3 text-left text-base transition-colors ${
                id === activeView
                  ? "bg-brand-primary font-bold text-white"
                  : "text-brand-body hover:bg-brand-tint hover:text-brand-primary-dark"
              }`}
            >
              <Icon size={18} aria-hidden />
              <span className="pt-0.5">{label}</span>
              {counts[id]?.count ? (
                <span className="ml-auto min-w-6 rounded-sm bg-brand-gold px-1.5 pt-0.5 text-center text-sm font-bold text-brand-primary-dark">
                  {counts[id].count}
                  <span className="sr-only"> {counts[id].label}</span>
                </span>
              ) : null}
            </button>
          ))}
        </nav>
        <div className="mt-4 mb-4 flex flex-col gap-1 lg:mt-auto">
          <OrderAlertsSwitch />
          <InstallAppButton className={FOOTER_BUTTON} />
          <button type="button" onClick={() => void signOut()} className={FOOTER_BUTTON}>
            <LogOut size={18} aria-hidden /> <span className="pt-0.5">Sign out</span>
          </button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 lg:py-9">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-6">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-[30px] leading-tight">{view.label}</h1>
              <p className="mt-1 text-brand-grey">{view.intro}</p>
            </div>
            {status === "ready" ? (
              <div className="flex flex-wrap gap-3">
                <Button disabled={refreshing} onClick={() => void refresh()}>
                  <RefreshCw size={16} aria-hidden className={refreshing ? "animate-spin" : ""} />
                  {refreshing ? "Refreshing…" : "Refresh"}
                </Button>
                {actions}
              </div>
            ) : null}
          </header>

          {status === "ready" && (loadError || unavailable.length > 0) ? (
            <p role="alert" className="rounded-sm bg-[#faeecb] px-4 py-3 text-[#6b4a00]">
              {loadError
                ? "Could not refresh, so you may be looking at older information. Please try again."
                : `Could not load ${unavailable.join(", ")}. Everything else is up to date. Refresh to try again.`}
            </p>
          ) : null}

          {status === "loading" ? (
            <div role="status" className="grid gap-5 sm:grid-cols-2">
              <span className="sr-only">Loading…</span>
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-36 animate-pulse rounded-sm border border-brand-line bg-white" />
              ))}
            </div>
          ) : status === "failed" ? (
            <div className="rounded-sm border border-brand-line bg-white px-6 py-16 text-center">
              <h2 className="text-xl">We could not load your store</h2>
              <p className="mt-2 mb-5 text-brand-grey">{loadError}</p>
              <Button variant="primary" disabled={refreshing} onClick={() => void refresh()}>
                {refreshing ? "Trying…" : "Try again"}
              </Button>
            </div>
          ) : (
            children
          )}
        </div>
      </main>

      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-5 z-50 flex justify-center">
        {toast ? (
          <p className="rounded-sm bg-brand-primary-dark px-5 py-3 font-bold text-white shadow-lg">{toast}</p>
        ) : null}
      </div>
    </div>
  );
}
