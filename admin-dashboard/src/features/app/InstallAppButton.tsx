"use client";

import React, { useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { Button, Dialog } from "@/components/ui";
import { isAppleMobile, isInstalledApp } from "@/lib/device";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

declare global {
  interface Window {
    installPrompt?: InstallPromptEvent | null;
  }
}

const subscribe = (onChange: () => void) => {
  window.addEventListener("installprompt", onChange);
  return () => window.removeEventListener("installprompt", onChange);
};

/** Shown only when this device can install the app and has not yet. */
export function InstallAppButton({ className }: { className: string }) {
  const [showSteps, setShowSteps] = useState(false);
  const way = useSyncExternalStore(
    subscribe,
    () => (window.installPrompt ? "prompt" : isAppleMobile() && !isInstalledApp() ? "steps" : null),
    () => null,
  );
  if (!way) return null;

  const install = async () => {
    if (way === "steps") return setShowSteps(true);
    const prompt = window.installPrompt;
    // A prompt can be used once. The browser sends a new one if it is dismissed.
    window.installPrompt = null;
    window.dispatchEvent(new Event("installprompt"));
    await prompt?.prompt();
  };

  return (
    <>
      <button type="button" onClick={() => void install()} className={className}>
        <Download size={18} aria-hidden /> <span className="pt-0.5">Install app</span>
      </button>
      {showSteps ? (
        <Dialog
          title="Install the app"
          onClose={() => setShowSteps(false)}
          footer={
            <Button variant="primary" onClick={() => setShowSteps(false)}>
              Got it
            </Button>
          }
        >
          <ol className="flex list-decimal flex-col gap-3 pl-5">
            <li>Tap the Share button in your browser.</li>
            <li>
              Choose <strong>Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong>Add</strong>, then open Abbeygate from your Home Screen.
            </li>
          </ol>
        </Dialog>
      ) : null}
    </>
  );
}
