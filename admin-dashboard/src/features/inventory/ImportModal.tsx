"use client";

import React, { useState } from "react";
import { Download } from "lucide-react";
import { Button, Dialog, ErrorText } from "@/components/ui";
import { useAdminStore } from "@/context/AdminStoreContext";
import { api, messageOf } from "@/lib/api-client";
import { columnGuide, templateCsv } from "@/lib/import/columns";
import type { NewProduct } from "@/lib/import/new-products";
import {
  FIELDS,
  decodeCsv,
  parseImport,
  toCsv,
  undoCsv,
  type FieldKey,
  type ImportMode,
  type ParsedImport,
  type ProductChange,
  type SkippedRow,
} from "@/lib/import/product-import";

const APPLY_SIZE = 20;
/** Smaller, because adding a product takes the website longer than updating one. */
const CREATE_SIZE = 10;
const SHOWN = 100;

const MODES: Array<{ id: ImportMode; title: string; text: string; template: string }> = [
  {
    id: "stock",
    title: "Update stock",
    text: "Your weekly update. Nothing else on the product changes.",
    template: "abbeygate-stock-template.csv",
  },
  {
    id: "details",
    title: "Update product details",
    text: "Names, prices, descriptions and Google text. Stock is not changed.",
    template: "abbeygate-details-template.csv",
  },
  {
    id: "new",
    title: "Add new products",
    text: "Adds products that are not on the website yet, as drafts. Existing ones are not changed.",
    template: "abbeygate-new-products-template.csv",
  },
];

type Plan = { changes: ProductChange[]; skipped: SkippedRow[]; unchanged: number };
type NewPlan = { add: NewProduct[]; skipped: SkippedRow[] };
type Result = { updated: number; failed: Array<{ sku: string; error: string }> };

function download(name: string, csv: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

const callImport = <T,>(body: unknown) => api<T>("/api/products/import", "POST", body);

const plural = (n: number) => `${n} ${n === 1 ? "product" : "products"}`;

const short = (value: string, field: FieldKey) => {
  if (value === "") return field === "stock" ? "not tracked" : "empty";
  const text = value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return text.length > 90 ? `${text.slice(0, 90)}…` : text;
};

function ColumnGuide({ mode, template }: { mode: ImportMode; template: string }) {
  const columns = columnGuide(mode);
  return (
    <details className="rounded-sm border border-brand-line">
      <summary id="column-guide" className="min-h-11 cursor-pointer px-4 py-2.5 font-bold text-brand-primary-dark">
        Which columns does the sheet need?
      </summary>
      <div className="border-t border-brand-line px-4 pt-3">
        <Button onClick={() => download(template, templateCsv(mode))}>
          <Download size={16} aria-hidden /> Download template
        </Button>
      </div>
      <p className="px-4 pt-3 text-[15px] text-brand-grey">
        Put the headings in the first row, spelled as below. Any order is fine, and other columns are ignored.
        {mode === "details" ? " Include only the columns you want to update." : ""}
      </p>
      <div tabIndex={0} role="region" aria-labelledby="column-guide" className="max-h-64 overflow-y-auto px-4 py-2">
        <dl className="divide-y divide-brand-line text-[15px]">
          {columns.map((c) => (
            <div key={c.heading} className="grid gap-x-5 gap-y-0.5 py-2.5 sm:grid-cols-2">
              <dt className="font-bold text-brand-primary-dark">
                {c.heading}
                {c.required ? <span className="ml-2 font-normal text-brand-outlet">Required</span> : null}
              </dt>
              <dd className="min-w-0">
                {c.help}
                <span className="block break-words text-brand-grey">Example: {c.example}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  );
}

export function ImportModal({ onClose }: { onClose: () => void }) {
  const { refresh } = useAdminStore();
  const [mode, setMode] = useState<ImportMode>("stock");
  const [parsed, setParsed] = useState<ParsedImport | null>(null);
  const [excluded, setExcluded] = useState<FieldKey[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [newPlan, setNewPlan] = useState<NewPlan | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const fields = (parsed?.fields || []).filter((f) => !excluded.includes(f));
  const skipped = [...(parsed?.skipped || []), ...(plan?.skipped || []), ...(newPlan?.skipped || [])].sort((a, b) => a.row - b.row);

  const isNew = mode === "new";
  const checked = isNew ? newPlan : plan;
  const count = isNew ? (newPlan?.add.length ?? 0) : (plan?.changes.length ?? 0);

  /** Nothing is saved here. It only works out what would change. */
  const check = async (sheet: ParsedImport, without: FieldKey[]) => {
    const fields = sheet.fields.filter((f) => !without.includes(f));
    setExcluded(without);
    setBusy(true);
    setError("");
    try {
      if (isNew) setNewPlan(await callImport<NewPlan>({ action: "preview-new", rows: sheet.rows, fields }));
      else setPlan(await callImport<Plan>({ action: "preview", rows: sheet.rows, fields }));
      setParsed(sheet);
    } catch (err) {
      // Never leave an older check on screen, because it would not match the chosen columns.
      setPlan(null);
      setNewPlan(null);
      setParsed(null);
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    let sheet: ParsedImport;
    try {
      sheet = parseImport(decodeCsv(await file.arrayBuffer()), mode);
    } catch (err) {
      return setError(err instanceof Error ? err.message : "Could not read this file.");
    }
    if (sheet.rows.length === 0) return setError("No products were found in this file.");
    await check(sheet, []);
  };

  const apply = async () => {
    if (!parsed || !plan) return;
    setBusy(true);
    setError("");
    download(`abbeygate-undo-${new Date().toISOString().slice(0, 16).replace(":", "")}.csv`, undoCsv(plan.changes));
    const rowByNumber = new Map(parsed.rows.map((r) => [r.row, r]));
    const total: Result = { updated: 0, failed: [] };
    for (let i = 0; i < plan.changes.length; i += APPLY_SIZE) {
      setProgress(i);
      const group = plan.changes.slice(i, i + APPLY_SIZE);
      try {
        const res = await callImport<Result>({
          action: "apply",
          fields,
          items: group.map((c) => ({ id: c.id, row: rowByNumber.get(c.row) })),
        });
        total.updated += res.updated;
        total.failed.push(...res.failed);
      } catch (err) {
        const message = messageOf(err);
        total.failed.push(...group.map((c) => ({ sku: c.sku, error: message })));
      }
    }
    setProgress(null);
    setResult(total);
    setBusy(false);
  };

  const create = async () => {
    if (!parsed || !newPlan) return;
    setBusy(true);
    setError("");
    const rowByNumber = new Map(parsed.rows.map((r) => [r.row, r]));
    const total: Result = { updated: 0, failed: [] };
    for (let i = 0; i < newPlan.add.length; i += CREATE_SIZE) {
      setProgress(i);
      const group = newPlan.add.slice(i, i + CREATE_SIZE);
      try {
        const res = await callImport<{ created: number; failed: Result["failed"] }>({
          action: "create",
          fields,
          rows: group.map((p) => rowByNumber.get(p.row)),
        });
        total.updated += res.created;
        total.failed.push(...res.failed);
      } catch (err) {
        const message = messageOf(err);
        total.failed.push(...group.map((p) => ({ sku: p.sku, error: message })));
      }
    }
    setProgress(null);
    setResult(total);
    setBusy(false);
  };

  const back = () => {
    setPlan(null);
    setNewPlan(null);
    setParsed(null);
    setError("");
  };

  const close = () => {
    if (busy) return;
    onClose();
    if (result) void refresh();
  };

  return (
    <Dialog
      title="Upload spreadsheet"
      width="max-w-3xl"
      onClose={close}
      footer={
        <>
          <Button disabled={busy} onClick={checked && !result ? back : close}>
            {result ? "Close" : checked ? "Back" : "Cancel"}
          </Button>
          {result ? null : checked ? (
            <Button variant="primary" disabled={busy || count === 0} onClick={() => void (isNew ? create() : apply())}>
              {progress !== null
                ? `${isNew ? "Adding" : "Updating"} ${progress} of ${count}…`
                : `${isNew ? "Add" : "Update"} ${plural(count)}`}
            </Button>
          ) : null}
        </>
      }
    >
      {result ? (
        <>
          <p role="status" className="font-bold text-brand-primary-dark">
            {plural(result.updated)} {isNew ? "added" : "updated"}
            {result.failed.length > 0 ? `, ${result.failed.length} failed` : ""}.
          </p>
          <p className="text-[15px] text-brand-grey">
            {isNew
              ? "They are saved as drafts, so customers cannot see them yet. Find them in the Drafts tab, add photos, then publish."
              : "Keep the file that was just downloaded. Uploading it puts the old values back."}
          </p>
          {result.failed.length > 0 ? (
            <ul className="text-[15px] text-brand-outlet">
              {result.failed.map((f) => (
                <li key={f.sku}>
                  <strong>{f.sku}</strong>: {f.error}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : checked ? (
        <>
          <p className="font-bold text-brand-primary-dark">
            {plan
              ? `${plan.changes.length} to update, ${plan.unchanged} already correct, ${skipped.length} skipped`
              : `${count} to add as drafts, ${skipped.length} skipped`}
          </p>
          {parsed && parsed.fields.length > 1 ? (
            <details className="text-[15px]">
              <summary className="cursor-pointer font-bold text-brand-primary-dark">
                Choose what to {isNew ? "use" : "update"} ({fields.length} of {parsed.fields.length})
              </summary>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                {parsed.fields.map((f) => (
                  <label key={f} className="inline-flex min-h-8 items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={!excluded.includes(f)}
                      disabled={
                        busy ||
                        (isNew && (f === "name" || f === "price")) ||
                        (fields.length === 1 && !excluded.includes(f))
                      }
                      onChange={() =>
                        void check(parsed, excluded.includes(f) ? excluded.filter((x) => x !== f) : [...excluded, f])
                      }
                    />
                    {FIELDS[f].label}
                  </label>
                ))}
              </div>
            </details>
          ) : null}
          {newPlan && newPlan.add.length > 0 ? (
            <ul className="max-h-[38vh] divide-y divide-brand-line overflow-y-auto rounded-sm border border-brand-line text-[15px]">
              {newPlan.add.map((p) => (
                <li key={p.row} className="px-3 py-2">
                  <strong className="text-brand-primary-dark">{p.name}</strong>{" "}
                  <span className="text-brand-grey">
                    {p.sku} · £{Number(p.price).toFixed(2)}
                  </span>
                  <div className="mt-0.5">{[...p.categories, ...p.options].join(" · ") || "No category or filters"}</div>
                  {p.unmatched.length > 0 ? (
                    <div className="mt-0.5 text-brand-outlet">Not on the website: {p.unmatched.join(", ")}</div>
                  ) : null}
                  {p.outlet ? (
                    <div className="mt-0.5 text-brand-grey">
                      Marked for Outlet. Switch it on in the product list, as it takes 50% off.
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {newPlan?.add.some((p) => p.unmatched.length > 0) ? (
            <p className="text-[15px] text-brand-grey">
              Products are still added without the parts marked “Not on the website”. You can choose those when editing.
            </p>
          ) : null}
          {plan && plan.changes.length > 0 ? (
            <div className="max-h-[38vh] overflow-y-auto rounded-sm border border-brand-line">
              {plan.changes.slice(0, SHOWN).map((c) => (
                <div key={c.id} className="border-b border-brand-line px-3 py-2 text-[15px] last:border-0">
                  <strong className="text-brand-primary-dark">{c.name}</strong>{" "}
                  <span className="text-brand-grey">{c.sku}</span>
                  {c.changes.map((x) => (
                    <div key={x.field} className="mt-0.5">
                      {FIELDS[x.field].label}:{" "}
                      <span className="text-brand-grey line-through">{short(x.from, x.field)}</span>{" "}
                      → <strong>{short(x.to, x.field)}</strong>
                    </div>
                  ))}
                </div>
              ))}
              {plan.changes.length > SHOWN ? (
                <p className="px-3 py-2 text-[15px] text-brand-grey">
                  And {plan.changes.length - SHOWN} more. The full list is in the changes file.
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-wrap gap-4 text-[15px]">
            {plan && plan.changes.length > 0 ? (
              <button
                type="button"
                className="text-brand-primary underline"
                onClick={() =>
                  download(
                    "abbeygate-import-changes.csv",
                    toCsv([
                      ["Row", "SKU", "Product", "Field", "Now", "After"],
                      ...plan.changes.flatMap((c) =>
                        c.changes.map((x) => [c.row, c.sku, c.name, FIELDS[x.field].label, x.from, x.to]),
                      ),
                    ]),
                  )
                }
              >
                Download all changes
              </button>
            ) : null}
            {skipped.length > 0 ? (
              <button
                type="button"
                className="text-brand-primary underline"
                onClick={() =>
                  download(
                    "abbeygate-import-skipped.csv",
                    toCsv([
                      ["Row", "SKU", "Product", "Reason"],
                      ...skipped.map((s) => [s.row, s.sku, s.name, s.reason]),
                    ]),
                  )
                }
              >
                Download skipped rows
              </button>
            ) : null}
          </div>
          {skipped.length > 0 ? (
            <details className="text-[15px]">
              <summary className="cursor-pointer font-bold text-brand-primary-dark">
                Skipped rows ({skipped.length})
              </summary>
              <ul className="mt-1 max-h-40 overflow-y-auto">
                {skipped.map((s) => (
                  <li key={s.row}>
                    Row {s.row} · <strong>{s.sku || "no SKU"}</strong> {s.name}: {s.reason}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </>
      ) : (
        <>
          <fieldset className="grid gap-3 sm:grid-cols-3">
            <legend className="mb-1 text-[15px] font-bold text-brand-primary-dark">What do you want to do?</legend>
            {MODES.map((m) => (
              <label
                key={m.id}
                className={`cursor-pointer rounded-sm border p-3 ${
                  mode === m.id ? "border-brand-primary bg-brand-tint" : "border-brand-line"
                }`}
              >
                <input
                  type="radio"
                  name="import-mode"
                  className="mr-2"
                  checked={mode === m.id}
                  disabled={busy}
                  onChange={() => {
                    setMode(m.id);
                    setError("");
                  }}
                />
                <strong className="text-brand-primary-dark">{m.title}</strong>
                <span className="mt-1 block text-[15px] text-brand-grey">{m.text}</span>
              </label>
            ))}
          </fieldset>
          <label
            className={`relative grid min-h-24 place-items-center content-center gap-1 rounded-sm border-2 border-dashed border-brand-field bg-brand-cream px-4 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-accent ${
              busy ? "" : "cursor-pointer hover:border-brand-primary"
            }`}
          >
            <strong role="status" className="text-brand-primary">
              {busy ? "Checking your file…" : "Choose your CSV file"}
            </strong>
            <span className="text-[15px] text-brand-grey">
              {busy ? "This can take a few seconds." : "You will see every change before anything is saved."}
            </span>
            <input
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              className="sr-only"
              onChange={(e) => {
                void chooseFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <p className="text-[15px] text-brand-grey">In Excel: File, Save As, then “CSV UTF-8”.</p>
          <ColumnGuide key={mode} mode={mode} template={MODES.find((m) => m.id === mode)!.template} />
        </>
      )}
      <ErrorText>{error}</ErrorText>
    </Dialog>
  );
}
