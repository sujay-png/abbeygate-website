"use client";

import React, { useEffect, useState } from "react";
import { useAdminStore } from "@/context/AdminStoreContext";
import { messageOf } from "@/lib/api-client";
import { disablePush, enablePush, getPushState, renewPush, type PushState } from "@/lib/push/browser";

const NOTES: Partial<Record<PushState, string>> = {
  blocked: "Blocked. Allow notifications for this site in your browser settings.",
  "needs-install": "Install the app first, then turn this on there.",
};

/** Turns new-order alerts on or off for this phone or computer. */
export function OrderAlertsSwitch() {
  const { notify } = useAdminStore();
  const [state, setState] = useState<PushState>("unsupported");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    getPushState()
      .then((next) => {
        if (mounted) setState(next);
        if (next === "on") return renewPush();
      })
      .catch((err) => console.warn("Order alerts:", err));
    return () => {
      mounted = false;
    };
  }, []);

  if (state === "unsupported") return null;

  const change = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) setState(await enablePush());
      else {
        await disablePush();
        setState("off");
      }
    } catch (err) {
      notify(messageOf(err));
    }
    setBusy(false);
  };

  const note = busy
    ? state === "on"
      ? "Turning off…"
      : "Turning on. This can take a moment."
    : (NOTES[state] ?? "On this device, even when the app is closed.");
  return (
    <label className="mx-3 flex items-center gap-3 rounded-sm px-3 py-2.5">
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-brand-primary-dark">Order alerts</span>
        <span className="block text-sm leading-snug text-brand-grey">{note}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={state === "on"}
        disabled={busy || state === "blocked" || state === "needs-install"}
        onChange={(e) => void change(e.target.checked)}
        className="relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full bg-brand-field transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform checked:bg-brand-primary checked:after:translate-x-5 disabled:cursor-not-allowed disabled:opacity-50"
      />
    </label>
  );
}
