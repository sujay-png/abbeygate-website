"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { AdminState, OrderStatusOption } from "@/types/admin";
import { makeSeedState } from "@/data/seed";
import { DEFAULT_WP_ORDER_STATUSES } from "@/data/order-statuses";
import { ConfirmModal, type ConfirmOptions } from "@/components/ui/ConfirmModal";

const EMPTY_STATE: AdminState = {
  products: [],
  categories: [],
  brands: [],
  attributes: [],
  tags: [],
  orders: [],
  coupons: [],
  enquiries: [],
  tickets: [],
  posts: [],
  postCategories: [],
  postTags: [],
};

interface AdminStoreContextValue {
  state: AdminState;
  setState: React.Dispatch<React.SetStateAction<AdminState>>;
  orderStatuses: OrderStatusOption[];
  isLive: boolean;
  wpPostsWriteEnabled: boolean;
  ticketsNote: string | null;
  enquiriesNote: string | null;
  loading: boolean;
  loadError: string | null;
  refreshLive: (showToast?: boolean) => Promise<void>;
  notify: (message: string) => void;
  confirmAction: (options: ConfirmOptions) => void;
  toastMessage: string | null;
}

const AdminStoreContext = createContext<AdminStoreContextValue | null>(null);

export function AdminStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AdminState>(EMPTY_STATE);
  const [orderStatuses, setOrderStatuses] =
    useState<OrderStatusOption[]>(DEFAULT_WP_ORDER_STATUSES);
  const [isLive, setIsLive] = useState(false);
  const [wpPostsWriteEnabled, setWpPostsWriteEnabled] = useState(false);
  const [ticketsNote, setTicketsNote] = useState<string | null>(null);
  const [enquiriesNote, setEnquiriesNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmOptions | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const notify = useCallback((msg: string) => setToastMessage(msg), []);

  const refreshLive = useCallback(
    async (showToast = false) => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch("/api/dashboard", { cache: "no-store" });
        if (res.status === 401) {
          // Full reload, so no store data is carried across a sign-in change.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/login");
          return;
        }
        const data = (await res.json()) as Partial<AdminState> & {
          configured?: boolean;
          wpPostsWriteEnabled?: boolean;
          orderStatuses?: OrderStatusOption[];
          ticketsNote?: string | null;
          enquiriesNote?: string | null;
          error?: string;
        };

        if (!res.ok || data.configured === false) {
          setIsLive(false);
          setState(makeSeedState());
          setOrderStatuses(DEFAULT_WP_ORDER_STATUSES);
          setTicketsNote(null);
          setEnquiriesNote(null);
          setLoadError(
            data.error ||
              "Add WOOCOMMERCE_CONSUMER_KEY and WOOCOMMERCE_CONSUMER_SECRET to admin-dashboard/.env.local.",
          );
          if (showToast) notify("WordPress credentials missing in .env.local.");
          return;
        }

        setIsLive(true);
        setWpPostsWriteEnabled(Boolean(data.wpPostsWriteEnabled));
        setTicketsNote(data.ticketsNote || null);
        setEnquiriesNote(data.enquiriesNote || null);
        setState({
          products: data.products || [],
          categories: data.categories || [],
          brands: data.brands || [],
          attributes: data.attributes || [],
          tags: data.tags || [],
          orders: data.orders || [],
          coupons: data.coupons || [],
          enquiries: data.enquiries || [],
          tickets: data.tickets || [],
          posts: data.posts || [],
          postCategories: data.postCategories || [],
          postTags: data.postTags || [],
        });
        if (Array.isArray(data.orderStatuses) && data.orderStatuses.length > 0) {
          setOrderStatuses(data.orderStatuses);
        }
        if (showToast) notify("Synced with WordPress.");
      } catch (err) {
        setIsLive(false);
        setState(makeSeedState());
        setLoadError(err instanceof Error ? err.message : "Could not reach WordPress API.");
        if (showToast) notify("Could not reach WordPress.");
      } finally {
        setLoading(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    void refreshLive(false);
  }, [refreshLive]);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 2800);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const confirmAction = useCallback((options: ConfirmOptions) => {
    setPendingConfirm(options);
  }, []);

  const handleConfirm = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.onConfirm();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setConfirmBusy(false);
      setPendingConfirm(null);
    }
  };

  return (
    <AdminStoreContext.Provider
      value={{
        state,
        setState,
        orderStatuses,
        isLive,
        wpPostsWriteEnabled,
        ticketsNote,
        enquiriesNote,
        loading,
        loadError,
        refreshLive,
        notify,
        confirmAction,
        toastMessage,
      }}
    >
      {children}
      <ConfirmModal
        options={pendingConfirm}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={() => void handleConfirm()}
      />
    </AdminStoreContext.Provider>
  );
}

export function useAdminStore() {
  const ctx = useContext(AdminStoreContext);
  if (!ctx) throw new Error("useAdminStore must be used inside AdminStoreProvider");
  return ctx;
}
