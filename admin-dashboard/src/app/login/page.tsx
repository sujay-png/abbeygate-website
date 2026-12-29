"use client";

import React, { useState } from "react";

const inputClass =
  "h-10 rounded-[8px] border border-brand-primary-dark/20 px-3 text-sm font-normal outline-none focus:border-brand-accent";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const signIn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
      });
      if (res.ok) {
        // Full reload, so no store data is carried across a sign-in change.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/");
        return;
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      setError(json.error || "Could not sign in.");
    } catch {
      setError("Could not sign in. Check your connection.");
    }
    setBusy(false);
  };

  return (
    <main className="grid min-h-screen place-items-center p-4">
      <form
        method="post"
        onSubmit={(e) => void signIn(e)}
        className="flex w-full max-w-sm flex-col gap-4 rounded-[6px] border border-[#dad5cc] bg-white p-7"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo/abbeygate-business-logo.png" alt="Abbeygate Business" className="mx-auto max-h-10" />
        <div>
          <h1 className="text-lg font-bold text-brand-primary-dark">Sign in</h1>
          <p className="text-xs text-brand-grey">Use your WordPress username and password.</p>
        </div>
        <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
          Username or email
          <input name="username" autoComplete="username" required className={inputClass} />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold text-brand-primary-dark">
          Password
          <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
        </label>
        {error ? (
          <p role="alert" className="text-xs font-bold text-[#922020]">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={busy}
          className="h-10 rounded-[5px] bg-brand-primary text-sm font-bold text-white hover:bg-brand-primary-dark disabled:opacity-60"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
