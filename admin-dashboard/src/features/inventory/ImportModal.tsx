"use client";

import React, { useMemo, useState } from "react";
import { Button, Dialog, ErrorText } from "@/components/ui";
import { useAdminStore } from "@/context/AdminStoreContext";
import { api, messageOf } from "@/lib/api-client";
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
  { id: "stock", title: "Stock only", text: "Your weekly update. Nothing else on the product changes." },
  { id: "details", title: "Product details", text: "Names, prices, descriptions and Google text. Stock is not changed." },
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

const callImport = <T,>(body: unknown) => api<T>("/api/products/import", "POST", body);

const plural = (n: number) => `${n} ${n === 1 ? "product" : "products"}`;

const short = (value: string, field: FieldKey) => {
  if (value === "") return field === "stock" ? "not tracked" : "empty";
  const text = value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return text.length > 90 ? `${text.slice(0, 90)}…` : text;
};

export function ImportModal({ onClose }: { onClose: () => void }) {
  const { refresh } = useAdminStore();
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
      setError(messageOf(err));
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
        const message = messageOf(err);
        total.failed.push(...group.map((c) => ({ sku: c.sku, error: message })));
      }
    }
    setProgress(null);
    setResult(total);
    setBusy(false);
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
          <Button disabled={busy} onClick={plan && !result ? () => setPlan(null) : close}>
            {result ? "Close" : plan ? "Back" : "Cancel"}
          </Button>
          {result ? null : plan ? (
            <Button variant="primary" disabled={busy || plan.changes.length === 0} onClick={() => void apply()}>
              {progress !== null
                ? `Updating ${progress} of ${plan.changes.length}…`
                : `Update ${plural(plan.changes.length)}`}
            </Button>
          ) : (
            <Button
              variant="primary"
              disabled={busy || !parsed || parsed.rows.length === 0 || fields.length === 0}
              onClick={() => void preview()}
            >
              {busy ? "Checking…" : "Check changes"}
            </Button>
          )}
        </>
      }
    >
      {result ? (
        <>
          <p role="status" className="font-bold text-brand-primary-dark">
            {plural(result.updated)} updated
            {result.failed.length > 0 ? `, ${result.failed.length} failed` : ""}.
          </p>
          <p className="text-[15px] text-brand-grey">
            Keep the file that was just downloaded. Uploading it puts the old values back.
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
      ) : plan ? (
        <>
          <p className="font-bold text-brand-primary-dark">
            {plan.changes.length} to update, {plan.unchanged} already correct, {skipped.length} skipped
          </p>
          {plan.changes.length > 0 ? (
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
          <p className="text-brand-grey">
            Save the sheet as “CSV UTF-8” first. Products are matched by SKU, blank cells are ignored, and new products are
            never created.
          </p>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-1 text-[15px] font-bold text-brand-primary-dark">What should this update?</legend>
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
                  onChange={() => {
                    setMode(m.id);
                    setExcluded([]);
                  }}
                />
                <strong className="text-brand-primary-dark">{m.title}</strong>
                <span className="mt-1 block text-[15px] text-brand-grey">{m.text}</span>
              </label>
            ))}
          </fieldset>
          <label className="block cursor-pointer">
            <div className="grid h-20 place-items-center rounded-sm border-2 border-dashed border-brand-field bg-brand-cream text-[15px] font-bold text-brand-primary">
              {fileName || "Choose your CSV file"}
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
            <div className="text-[15px]">
              <div className="mb-1 font-bold text-brand-primary-dark">
                {parsed.rows.length} rows found. Update these columns:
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
                    {parsed.ignoredColumns.length} other columns will not be used
                  </summary>
                  {parsed.ignoredColumns.join(", ")}
                </details>
              ) : null}
            </div>
          ) : null}
        </>
      )}
      <ErrorText>{parseError || error}</ErrorText>
    </Dialog>
  );
}
