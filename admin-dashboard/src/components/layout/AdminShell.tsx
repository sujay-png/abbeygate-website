"use client";

import React, { useState } from "react";
import {
  LayoutDashboard,
  LogOut,
  Package,
  FolderTree,
  Truck,
  FileText,
  Tag,
  Mail,
  MessageSquare,
  Menu,
  X,
  Plus,
  RefreshCw,
} from "lucide-react";
import type { AdminView } from "@/types/admin";
import { useAdminStore } from "@/context/AdminStoreContext";
import { getStockMeta } from "@/data/seed";
import { ACTIVE_ORDER_SLUGS } from "@/data/order-statuses";

const VIEW_META: Record<AdminView, { title: string; cta: string }> = {
  overview: { title: "Dashboard", cta: "Add Product" },
  inventory: { title: "Manage Products", cta: "Add Product" },
  catalog: { title: "Categories & Attributes", cta: "Add Product" },
  orders: { title: "Orders & Tracking", cta: "Add Product" },
  posts: { title: "Posts", cta: "Add Post" },
  coupons: { title: "Coupons", cta: "New Coupon" },
  enquiries: { title: "Enquiries", cta: "Add Enquiry" },
  tickets: { title: "Support Tickets", cta: "Add Ticket" },
};

export function AdminShell({
  activeView,
  onNavigate,
  onPrimaryAction,
  children,
}: {
  activeView: AdminView;
  onNavigate: (view: AdminView) => void;
  onPrimaryAction: () => void;
  children: React.ReactNode;
}) {
  const { state, loading, loadError, refreshLive, toastMessage } = useAdminStore();
  const [mobileOpen, setMobileOpen] = useState(false);

  const lowCount = state.products.filter(
    (p) => p.status !== "trash" && ["low", "out"].includes(getStockMeta(p).key),
  ).length;
  const procOrders = state.orders.filter((o) =>
    ACTIVE_ORDER_SLUGS.has(o.status),
  ).length;
  const openEnq = state.enquiries.filter((e) => e.status !== "replied").length;
  const openTkt = state.tickets.filter((t) => t.status === "open").length;

  const navItems: Array<{
    id: AdminView;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    muted?: boolean;
  }> = [
    { id: "overview", label: "Dashboard", icon: <LayoutDashboard size={17} /> },
    {
      id: "inventory",
      label: "Manage Products",
      icon: <Package size={17} />,
      badge: lowCount || undefined,
    },
    {
      id: "catalog",
      label: "Categories & Attributes",
      icon: <FolderTree size={17} />,
    },
    {
      id: "orders",
      label: "Orders",
      icon: <Truck size={17} />,
      badge: procOrders || undefined,
      muted: true,
    },
    { id: "posts", label: "Posts", icon: <FileText size={17} /> },
    { id: "coupons", label: "Coupons", icon: <Tag size={17} /> },
    {
      id: "enquiries",
      label: "Enquiries",
      icon: <Mail size={17} />,
      badge: openEnq || undefined,
    },
    {
      id: "tickets",
      label: "Tickets",
      icon: <MessageSquare size={17} />,
      badge: openTkt || undefined,
    },
  ];

  const meta = VIEW_META[activeView];

  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    // Full reload, so no store data is carried across a sign-in change.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  };

  const handleNav = (id: AdminView) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  return (
    <div className="flex min-h-screen">
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[244px] shrink-0 flex-col gap-5 bg-brand-primary-dark px-3.5 py-5 text-brand-cream transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-1 items-center justify-center rounded-[5px] bg-white px-3 py-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/logo/abbeygate-business-logo.png"
              alt="Abbeygate Business"
              className="max-h-8 w-auto object-contain"
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-[5px] p-1.5 text-brand-cream hover:bg-white/10 lg:hidden"
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex flex-col gap-1" aria-label="Main navigation">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`flex w-full items-center gap-3 rounded-[5px] px-3 py-2.5 text-left text-[13.5px] transition ${
                  isActive
                    ? "bg-brand-primary font-bold text-white shadow-[inset_3px_0_0_#c9a63f]"
                    : "text-brand-cream/85 hover:bg-white/10 hover:text-white"
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
                {item.badge ? (
                  <span
                    className={`ml-auto rounded-[4px] px-1.5 py-0.5 text-[10.5px] font-bold ${
                      item.muted
                        ? "bg-white/15 text-brand-cream"
                        : "bg-brand-gold text-brand-primary-dark"
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => void signOut()}
          className="mt-auto flex items-center gap-3 rounded-[5px] px-3 py-2.5 text-left text-[13.5px] text-brand-cream/85 transition hover:bg-white/10 hover:text-white"
        >
          <LogOut size={17} /> Sign out
        </button>
      </aside>

      {mobileOpen ? (
        <button
          type="button"
          aria-label="Close menu backdrop"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-30 bg-brand-body/45 lg:hidden"
        />
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-brand-primary-dark/14 bg-white px-4 py-3.5 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-[8px] bg-brand-primary-dark text-brand-cream lg:hidden"
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <h1 className="truncate text-xl font-bold text-brand-primary-dark">
              {meta.title}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshLive(true)}
              disabled={loading}
              title="Refresh data from WordPress"
              className="inline-flex h-9 items-center gap-1.5 rounded-[5px] border border-[#d4cfc7] bg-white px-3 text-xs font-bold text-brand-primary-dark transition hover:border-brand-accent hover:bg-brand-tint disabled:opacity-60"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex h-9 items-center gap-1.5 rounded-[5px] bg-brand-primary px-3.5 text-sm font-bold text-white transition hover:bg-brand-primary-dark"
            >
              <Plus size={15} />
              <span>{meta.cta}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1220px] flex-1 flex-col gap-5 px-4 py-6 pb-14 sm:px-7">
          {loadError ? (
            <div className="rounded-[8px] border border-[#d1b051] bg-[#fcf2d6] px-4 py-2.5 text-xs text-[#694900]">
              {loadError}
            </div>
          ) : null}

          {loading ? (
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-24 animate-pulse rounded-[10px] border border-brand-primary-dark/10 bg-white/70"
                />
              ))}
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {toastMessage ? (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 rounded-[8px] border-l-4 border-brand-gold bg-brand-primary-dark px-4 py-3 text-sm font-medium text-brand-cream shadow-lg"
        >
          {toastMessage}
        </div>
      ) : null}
    </div>
  );
}
