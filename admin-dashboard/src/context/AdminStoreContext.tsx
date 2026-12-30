"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { ConfirmModal, type ConfirmOptions } from "@/components/ui/ConfirmModal";
import { DEFAULT_ORDER_STATUSES } from "@/data/order-statuses";
import { api, messageOf } from "@/lib/api-client";
import type { AdminState, Product } from "@/types/admin";

const EMPTY_STATE: AdminState = {
  products: [],
  categories: [],
  attributes: [],
  orders: [],
  orderStatuses: DEFAULT_ORDER_STATUSES,
  coupons: [],
  posts: [],
  inbox: null,
  canEditMedia: false,
};

interface AdminStoreContextValue {
  state: AdminState;
  setState: React.Dispatch<React.SetStateAction<AdminState>>;
  /** Replaces a product with the version the website saved, or adds it to the top. */
  putProduct: (product: Product) => void;
  /** "ready" stays set during a refresh, so open work is never thrown away. */
  status: "loading" | "ready" | "failed";
  refreshing: boolean;
  loadError: string;
  unavailable: string[];
  refresh: () => Promise<void>;
  notify: (message: string) => void;
  confirmAction: (options: ConfirmOptions) => void;
  toast: string;
}

const AdminStoreContext = createContext<AdminStoreContextValue | null>(null);

export function AdminStoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AdminState>(EMPTY_STATE);
  const [status, setStatus] = useState<AdminStoreContextValue["status"]>("loading");
  const [refreshing, setRefreshing] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [toast, setToast] = useState("");
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmOptions | null>(null);

  const load = useCallback(async () => {
    try {
      const { unavailable: missing, ...data } = await api<AdminState & { unavailable: string[] }>("/api/dashboard");
      setState(data);
      setUnavailable(missing);
      setLoadError("");
      setStatus("ready");
    } catch (err) {
      setLoadError(messageOf(err));
      setStatus((prev) => (prev === "ready" ? prev : "failed"));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // State is only set after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const refresh = useCallback(() => {
    setRefreshing(true);
    return load();
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const putProduct = useCallback((product: Product) => {
    setState((prev) => ({
      ...prev,
      products: prev.products.some((p) => p.id === product.id)
        ? prev.products.map((p) => (p.id === product.id ? product : p))
        : [product, ...prev.products],
    }));
  }, []);

  return (
    <AdminStoreContext.Provider
      value={{
        state,
        setState,
        putProduct,
        status,
        refreshing,
        loadError,
        unavailable,
        refresh,
        notify: setToast,
        confirmAction: setPendingConfirm,
        toast,
      }}
    >
      {children}
      {pendingConfirm ? <ConfirmModal options={pendingConfirm} onClose={() => setPendingConfirm(null)} /> : null}
    </AdminStoreContext.Provider>
  );
}

export function useAdminStore() {
  const ctx = useContext(AdminStoreContext);
  if (!ctx) throw new Error("useAdminStore must be used inside AdminStoreProvider");
  return ctx;
}
