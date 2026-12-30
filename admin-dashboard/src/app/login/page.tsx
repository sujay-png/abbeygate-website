"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button, ErrorText, Field, inputClass } from "@/components/ui";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(false);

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
    <main data-full-bleed className="flex min-h-dvh flex-col bg-white lg:grid lg:grid-cols-[minmax(28rem,5fr)_7fr]">
      <div className="order-2 flex flex-1 flex-col px-6 py-8 sm:px-12 lg:order-1 lg:px-16 lg:py-12">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/logo/abbeygate-business-logo.png"
          alt="Abbeygate Business"
          className="h-14 w-auto self-start lg:h-16"
        />
        <form
          method="post"
          onSubmit={(e) => void signIn(e)}
          className="my-auto flex w-full max-w-md flex-col gap-6 py-10"
        >
          <div className="mb-2">
            <h1 className="text-4xl">Welcome back</h1>
            <p className="mt-3 text-lg text-brand-grey">Sign in with your usual WordPress account.</p>
          </div>
          <Field label="Username or email">
            <input name="username" autoComplete="username" required className={`${inputClass} min-h-13`} />
          </Field>
          <div className="relative">
            <Field label="Password">
              <input
                name="password"
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                required
                className={`${inputClass} min-h-13 pr-14`}
              />
            </Field>
            <button
              type="button"
              aria-label="Show password"
              aria-pressed={visible}
              onClick={() => setVisible(!visible)}
              className="absolute right-1 bottom-1 grid size-11 place-items-center rounded-sm text-brand-grey hover:text-brand-primary"
            >
              {visible ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
            </button>
          </div>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" variant="primary" disabled={busy} className="min-h-13 text-lg">
            {busy ? "Signing in…" : "Sign in"}
          </Button>
        </form>
      </div>
      <div className="relative order-1 h-44 bg-brand-primary-dark sm:h-60 lg:order-2 lg:h-auto">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/login/foil-stamping.webp"
          alt=""
          className="absolute inset-0 size-full object-cover object-[45%_78%]"
        />
      </div>
    </main>
  );
}
