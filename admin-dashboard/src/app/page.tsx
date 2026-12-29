"use client";

import React, { useState } from "react";
import { AdminStoreProvider } from "@/context/AdminStoreContext";
import { AdminShell } from "@/components/layout/AdminShell";
import { OverviewView } from "@/features/overview/OverviewView";
import { ManageProductsView } from "@/features/inventory/ManageProductsView";
import { CatalogView } from "@/features/inventory/CatalogView";
import { ProductDrawer } from "@/features/inventory/ProductDrawer";
import { OrdersView } from "@/features/orders/OrdersView";
import { PostsView, type PostsTab } from "@/features/posts/PostsView";
import { CouponsView } from "@/features/coupons/CouponsView";
import { EnquiriesView } from "@/features/enquiries/EnquiriesView";
import { TicketsView } from "@/features/tickets/TicketsView";
import type { AdminView, Product } from "@/types/admin";

function AdminHubApp() {
  const [activeView, setActiveView] = useState<AdminView>("overview");
  const [postsTab, setPostsTab] = useState<PostsTab>("list");
  const [enqModalOpen, setEnqModalOpen] = useState(false);
  const [tktModalOpen, setTktModalOpen] = useState(false);

  // Slide-over Edit / Add Product drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerProduct, setDrawerProduct] = useState<Product | null>(null);

  const openAddProduct = () => {
    setDrawerProduct(null);
    setDrawerOpen(true);
  };

  const openEditProduct = (product: Product) => {
    setDrawerProduct(product);
    setDrawerOpen(true);
  };

  const handlePrimaryAction = () => {
    if (activeView === "posts") {
      setPostsTab("form");
    } else if (activeView === "enquiries") {
      setEnqModalOpen(true);
    } else if (activeView === "tickets") {
      setTktModalOpen(true);
    } else if (activeView === "coupons") {
      setActiveView("coupons");
    } else {
      openAddProduct();
    }
  };

  return (
    <>
      <AdminShell
        activeView={activeView}
        onNavigate={(view) => {
          setActiveView(view);
          if (view === "posts") setPostsTab("list");
        }}
        onPrimaryAction={handlePrimaryAction}
      >
        {activeView === "overview" ? (
          <OverviewView
            onNavigate={setActiveView}
            onEditProduct={openEditProduct}
          />
        ) : null}

        {activeView === "inventory" ? (
          <ManageProductsView onEditProduct={openEditProduct} />
        ) : null}

        {activeView === "catalog" ? <CatalogView /> : null}
        {activeView === "orders" ? <OrdersView /> : null}
        {activeView === "posts" ? (
          <PostsView tab={postsTab} onTabChange={setPostsTab} />
        ) : null}
        {activeView === "coupons" ? <CouponsView /> : null}
        {activeView === "enquiries" ? (
          <EnquiriesView
            modalOpen={enqModalOpen}
            onSetModalOpen={setEnqModalOpen}
          />
        ) : null}
        {activeView === "tickets" ? (
          <TicketsView
            modalOpen={tktModalOpen}
            onSetModalOpen={setTktModalOpen}
          />
        ) : null}
      </AdminShell>

      <ProductDrawer
        open={drawerOpen}
        product={drawerProduct}
        onClose={() => setDrawerOpen(false)}
      />
    </>
  );
}

export default function HomePage() {
  return (
    <AdminStoreProvider>
      <AdminHubApp />
    </AdminStoreProvider>
  );
}
