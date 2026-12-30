"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Upload } from "lucide-react";
import { AdminShell, VIEWS } from "@/components/layout/AdminShell";
import { Button } from "@/components/ui";
import { AdminStoreProvider, useAdminStore } from "@/context/AdminStoreContext";
import { CouponDialog, CouponsView } from "@/features/coupons/CouponsView";
import { EnquiriesView } from "@/features/inbox/EnquiriesView";
import { TicketsView } from "@/features/inbox/TicketsView";
import { CatalogView } from "@/features/inventory/CatalogView";
import { ImportModal } from "@/features/inventory/ImportModal";
import { ManageProductsView, type ProductTab } from "@/features/inventory/ManageProductsView";
import { ProductDrawer } from "@/features/inventory/ProductDrawer";
import { OrdersView } from "@/features/orders/OrdersView";
import { OverviewView } from "@/features/overview/OverviewView";
import { PostDialog, PostsView } from "@/features/posts/PostsView";
import type { AdminView, Coupon, Product, WpPost } from "@/types/admin";

type OpenDialog =
  | { kind: "product"; item: Product | null }
  | { kind: "coupon"; item: Coupon | null }
  | { kind: "post"; item: WpPost | null }
  | { kind: "import" };

const toView = (value: unknown): AdminView => VIEWS.find((v) => v.id === value)?.id ?? "overview";

function AdminApp() {
  const { state, status, refresh } = useAdminStore();
  // The screen is in the address, so Back works inside the installed app and its shortcuts can open one.
  const params = useSearchParams();
  const view = toView(params.get("view"));
  const setView = useCallback((next: AdminView) => {
    const url = next === "overview" ? "/" : `/?view=${next}`;
    if (url !== window.location.pathname + window.location.search) window.history.pushState(null, "", url);
    window.scrollTo(0, 0);
  }, []);

  // An order alert was clicked while the app was already open.
  useEffect(() => {
    const worker = navigator.serviceWorker;
    const onMessage = (event: MessageEvent<{ view?: string }>) => {
      setView(toView(event.data?.view));
      void refresh();
    };
    worker?.addEventListener("message", onMessage);
    return () => worker?.removeEventListener("message", onMessage);
  }, [refresh, setView]);

  const [productTab, setProductTab] = useState<ProductTab>("all");
  const [opened, setDialog] = useState<OpenDialog | null>(null);
  const fromShortcut = params.get("open") === "import" && status === "ready";
  const dialog: OpenDialog | null = opened ?? (fromShortcut ? { kind: "import" } : null);
  const close = () => {
    setDialog(null);
    if (fromShortcut) window.history.replaceState(null, "", "/");
  };

  const addButton = (label: string, open: OpenDialog) => (
    <Button variant="primary" onClick={() => setDialog(open)}>
      <Plus size={17} aria-hidden /> {label}
    </Button>
  );

  const actions =
    view === "inventory" ? (
      <>
        <Button onClick={() => setDialog({ kind: "import" })}>
          <Upload size={16} aria-hidden /> Upload spreadsheet
        </Button>
        {addButton("Add product", { kind: "product", item: null })}
      </>
    ) : view === "coupons" ? (
      addButton("New coupon", { kind: "coupon", item: null })
    ) : view === "posts" && state.canEditMedia ? (
      addButton("New post", { kind: "post", item: null })
    ) : null;

  return (
    <>
      <AdminShell activeView={view} onNavigate={setView} actions={actions}>
        {view === "overview" ? (
          <OverviewView
            onOrders={() => setView("orders")}
            onProducts={(tab) => {
              setProductTab(tab);
              setView("inventory");
            }}
            onImport={() => setDialog({ kind: "import" })}
            onAddProduct={() => setDialog({ kind: "product", item: null })}
            onNewCoupon={() => setDialog({ kind: "coupon", item: null })}
          />
        ) : null}
        {view === "inventory" ? (
          <ManageProductsView
            tab={productTab}
            onTabChange={setProductTab}
            onEditProduct={(item) => setDialog({ kind: "product", item })}
          />
        ) : null}
        {view === "orders" ? <OrdersView /> : null}
        {view === "enquiries" ? <EnquiriesView /> : null}
        {view === "tickets" ? <TicketsView /> : null}
        {view === "coupons" ? <CouponsView onEdit={(item) => setDialog({ kind: "coupon", item })} /> : null}
        {view === "catalog" ? <CatalogView /> : null}
        {view === "posts" ? <PostsView onEdit={(item) => setDialog({ kind: "post", item })} /> : null}
      </AdminShell>

      {dialog?.kind === "product" ? (
        <ProductDrawer
          key={dialog.item?.id ?? "new"}
          product={dialog.item}
          onClose={close}
          onOpen={(item) => setDialog({ kind: "product", item })}
        />
      ) : null}
      {dialog?.kind === "coupon" ? <CouponDialog coupon={dialog.item} onClose={close} /> : null}
      {dialog?.kind === "post" ? <PostDialog post={dialog.item} onClose={close} /> : null}
      {dialog?.kind === "import" ? <ImportModal onClose={close} /> : null}
    </>
  );
}

export default function HomePage() {
  return (
    <AdminStoreProvider>
      <Suspense>
        <AdminApp />
      </Suspense>
    </AdminStoreProvider>
  );
}
