import React from "react";
import { Field, inputClass } from "@/components/ui";

/** What Google shows for a page. Closed to begin with, because most people never need it. */
export function SeoFields({
  title,
  description,
  state = "ready",
  onChange,
}: {
  title: string;
  description: string;
  state?: "ready" | "loading" | "failed";
  onChange: (title: string, description: string) => void;
}) {
  return (
    <details className="rounded-sm border border-brand-line">
      <summary className="min-h-11 cursor-pointer px-4 py-2.5">
        <strong className="text-brand-primary-dark">Google listing (SEO)</strong>
        <span className="ml-2 text-brand-grey">
          {state === "failed" ? "Could not load" : state === "loading" ? "Loading…" : title || "Automatic"}
        </span>
      </summary>
      <div className="flex flex-col gap-5 border-t border-brand-line px-4 py-4">
        {state === "failed" ? (
          <p className="text-brand-grey">Close this and open it again to edit these.</p>
        ) : (
          <>
            <Field label="Page title" hint={`${title.length} of about 60 characters. Leave blank to use the usual title.`}>
              <input
                value={title}
                disabled={state === "loading"}
                onChange={(e) => onChange(e.target.value, description)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Google description"
              hint={`${description.length} of about 160 characters. Leave blank to use the usual text.`}
            >
              <textarea
                rows={3}
                value={description}
                disabled={state === "loading"}
                onChange={(e) => onChange(title, e.target.value)}
                className={`${inputClass} py-2.5`}
              />
            </Field>
          </>
        )}
      </div>
    </details>
  );
}
