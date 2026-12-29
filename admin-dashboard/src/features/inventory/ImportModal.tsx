"use client";

import React, { useMemo, useState } from "react";
import { useAdminStore } from "@/context/AdminStoreContext";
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
const SHOWN = 100;

const MODES: Array<{ id: ImportMode; title: string; text: string }> = [
  { id: "stock", title: "Stock only", text: "Weekly update. Changes quantities and availability, nothing else." },
  { id: "details", title: "Product details", text: "Names, prices, descriptions and SEO. Never touches stock." },
];

type Plan = { changes: ProductChange[]; skipped: SkippedRow[]; unchanged: number };
type Result = { updated: number; failed: Array<{ sku: string; error: string }> };

function download(name: string, csv: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

async function callImport<T>(body: unknown): Promise<T> {
  const res = await fetch("/api/products/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Import failed.");
  return json as T;
}

const short = (value: string, field: FieldKey) => {
  if (value === "") return field === "stock" ? "not tracked" : "empty";
  const text = value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return text.length > 90 ? `${text.slice(0, 90)}…` : text;
};

const buttonClass = "h-9 rounded-[5px] px-3 text-xs font-bold disabled:opacity-50";

export function ImportModal({ onClose }: { onClose: () => void }) {
  const { isLive, refreshLive } = useAdminStore();
  const [mode, setMode] = useState<ImportMode>("stock");
  const [fileName, setFileName] = useState("");
  const [csv, setCsv] = useState("");
  const [excluded, setExcluded] = useState<FieldKey[]>([]);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const { parsed, parseError } = useMemo<{ parsed: ParsedImport | null; parseError: string }>(() => {
    if (!csv) return { parsed: null, parseError: "" };
    try {
      return { parsed: parseImport(csv, mode), parseError: "" };
    } catch (err) {
      return { parsed: null, parseError: err instanceof Error ? err.message : "Could not read this file." };
    }
  }, [csv, mode]);

  const fields = (parsed?.fields || []).filter((f) => !excluded.includes(f));
  const skipped = [...(parsed?.skipped || []), ...(plan?.skipped || [])].sort((a, b) => a.row - b.row);

  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setFileName(file.name);
    setCsv(decodeCsv(await file.arrayBuffer()));
  };

  const preview = async () => {
    if (!parsed) return;
    setBusy(true);
    setError("");
    try {
      setPlan(await callImport<Plan>({ action: "preview", rows: parsed.rows, fields }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed.");
    } finally {
      setBusy(false);
    }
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
        const message = err instanceof Error ? err.message : "Request failed";
        total.failed.push(...group.map((c) => ({ sku: c.sku, error: message })));
      }
    }
    setProgress(null);
    setResult(total);
    setBusy(false);
  };

  // Refreshing unmounts this view, so it waits until the result has been read.
  const closeResult = () => {
    onClose();
    void refreshLive(false);
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-brand-body/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import CSV"
        className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-[6px] border border-[#dad5cc] bg-white shadow-xl"
      >
        <div className="border-b border-[#dad5cc] px-6 py-4">
          <h3 className="text-lg font-bold text-brand-primary-dark">Import CSV</h3>
          <p className="mt-0.5 text-xs text-brand-grey">
            Updates existing products by SKU. It never creates products, and blank cells are left alone.
          </p>
        </div>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-4 text-sm">
          {!isLive ? (
            <p className="text-[#922020]">Not connected to WordPress, so importing is unavailable.</p>
          ) : result ? (
            <>
              <p role="status" className="font-bold text-brand-primary-dark">
                {result.updated} product(s) updated
                {result.failed.length > 0 ? `, ${result.failed.length} failed` : ""}.
              </p>
              <p className="text-xs text-brand-grey">
                The previous values are in the undo file that was just downloaded.
              </p>
              {result.failed.length > 0 ? (
                <ul className="text-xs text-[#922020]">
                  {result.failed.map((f) => (
                    <li key={f.sku}>
                      <strong>{f.sku}</strong>: {f.error}
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : plan ? (
            <>
              <p className="font-bold text-brand-primary-dark">
                {plan.changes.length} to update, {plan.unchanged} already correct, {skipped.length} skipped
              </p>
              {plan.changes.length > 0 ? (
                <div className="max-h-[38vh] overflow-y-auto rounded-[5px] border border-[#dad5cc]">
                  {plan.changes.slice(0, SHOWN).map((c) => (
                    <div key={c.id} className="border-b border-[#eee9e2] px-3 py-2 text-xs last:border-0">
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
                    <p className="px-3 py-2 text-xs text-brand-grey">
                      And {plan.changes.length - SHOWN} more. The full list is in the changes file.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-4 text-xs">
                {plan.changes.length > 0 ? (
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
                <details className="text-xs">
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
              <fieldset className="grid gap-2 sm:grid-cols-2">
                <legend className="mb-1 text-xs font-bold text-brand-primary-dark">What should this update?</legend>
                {MODES.map((m) => (
                  <label
                    key={m.id}
                    className={`cursor-pointer rounded-[5px] border p-3 ${
                      mode === m.id ? "border-brand-primary bg-brand-tint" : "border-[#d4cfc7]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="import-mode"
                      className="mr-2"
                      checked={mode === m.id}
                      onChange={() => {
                        setMode(m.id);
                        setExcluded([]);
                      }}
                    />
                    <strong className="text-brand-primary-dark">{m.title}</strong>
                    <span className="mt-1 block text-xs text-brand-grey">{m.text}</span>
                  </label>
                ))}
              </fieldset>
              <label className="block cursor-pointer">
                <div className="grid h-20 place-items-center rounded-[5px] border-2 border-dashed border-[#c8c1b6] bg-brand-cream text-xs font-bold text-brand-primary">
                  {fileName || "Choose .csv file"}
                </div>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(e) => {
                    void chooseFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {parsed ? (
                <div className="text-xs">
                  <div className="mb-1 font-bold text-brand-primary-dark">
                    {parsed.rows.length} usable row(s). Columns to update:
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {parsed.fields.map((f) => (
                      <label key={f} className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={!excluded.includes(f)}
                          onChange={() =>
                            setExcluded((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]))
                          }
                        />
                        {FIELDS[f].label}
                      </label>
                    ))}
                  </div>
                  {parsed.ignoredColumns.length > 0 ? (
                    <details className="mt-2 text-brand-grey">
                      <summary className="cursor-pointer">
                        {parsed.ignoredColumns.length} other column(s) will not be imported
                      </summary>
                      {parsed.ignoredColumns.join(", ")}
                    </details>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
          {parseError || error ? (
            <p role="alert" className="text-xs font-bold text-[#922020]">
              {parseError || error}
            </p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#dad5cc] px-6 py-3">
          <button
            type="button"
            disabled={busy}
            onClick={result ? closeResult : plan ? () => setPlan(null) : onClose}
            className={`${buttonClass} border border-[#d4cfc7] text-brand-primary-dark`}
          >
            {result ? "Close" : plan ? "Back" : "Cancel"}
          </button>
          {isLive && !result ? (
            plan ? (
              <button
                type="button"
                disabled={busy || plan.changes.length === 0}
                onClick={() => void apply()}
                className={`${buttonClass} bg-brand-primary text-white`}
              >
                {progress !== null
                  ? `Updating ${progress} of ${plan.changes.length}…`
                  : `Update ${plan.changes.length} product(s)`}
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || !parsed || parsed.rows.length === 0 || fields.length === 0}
                onClick={() => void preview()}
                className={`${buttonClass} bg-brand-primary text-white`}
              >
                {busy ? "Checking…" : "Preview changes"}
              </button>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
