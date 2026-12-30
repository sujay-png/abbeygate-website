"use client";

import React, { useState } from "react";
import { Button, ErrorText, Field, inputClass } from "@/components/ui";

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
    <main className="grid min-h-dvh place-items-center bg-brand-soft p-4">
      <form
        method="post"
        onSubmit={(e) => void signIn(e)}
        className="flex w-full max-w-md flex-col gap-5 rounded-sm bg-white px-7 py-9 sm:px-10"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo/abbeygate-business-logo.png" alt="Abbeygate Business" className="mb-2 h-14 w-auto self-center" />
        <div>
          <h1 className="text-2xl">Sign in</h1>
          <p className="mt-1 text-brand-grey">Use your usual WordPress username and password.</p>
        </div>
        <Field label="Username or email">
          <input name="username" autoComplete="username" required className={inputClass} />
        </Field>
        <Field label="Password">
          <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" variant="primary" disabled={busy} className="min-h-12">
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </main>
  );
}
