"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function usePagination<T>(items: T[], defaultPageSize = 12) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(defaultPageSize);

  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize: (next: number) => {
      setPageSize(next);
      setPage(1);
    },
    totalItems,
    totalPages,
    pageItems,
  };
}

function getPageNumbers(current: number, total: number): Array<number | "..."> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | "..."> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push("...");
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < total - 1) pages.push("...");
  pages.push(total);
  return pages;
}

export function Pagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 25, 50],
}: {
  page: number;
  pageSize: number;
  totalItems: number;
  onPageChange: (next: number) => void;
  onPageSizeChange?: (next: number) => void;
  pageSizeOptions?: number[];
}) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);
  const pages = getPageNumbers(safePage, totalPages);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#dad5cc] bg-[#faf9f6] px-4 py-2.5 text-xs text-brand-grey">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Showing <strong className="text-brand-primary-dark">{start}</strong>–
          <strong className="text-brand-primary-dark">{end}</strong> of{" "}
          <strong className="text-brand-primary-dark">{totalItems}</strong>
        </span>
        {onPageSizeChange ? (
          <label className="inline-flex items-center gap-1.5">
            <span>Per page</span>
            <select
              aria-label="Items per page"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="h-7 rounded-[4px] border border-[#d4cfc7] bg-white px-1.5 text-xs font-bold text-brand-primary-dark outline-none focus:border-brand-primary"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {totalPages > 1 ? (
        <nav className="inline-flex items-center gap-1" aria-label="Pagination">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Previous page"
            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[#d4cfc7] bg-white px-2 font-bold text-brand-primary-dark transition hover:bg-brand-cream disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft size={13} />
            <span className="hidden sm:inline">Prev</span>
          </button>

          {pages.map((p, idx) =>
            p === "..." ? (
              <span key={`ellipsis-${idx}`} className="px-1.5 text-brand-grey">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={p === safePage ? "page" : undefined}
                className={`h-7 min-w-[28px] rounded-[4px] border px-2 font-bold transition ${
                  p === safePage
                    ? "border-brand-primary bg-brand-primary text-white"
                    : "border-[#d4cfc7] bg-white text-brand-primary-dark hover:bg-brand-cream"
                }`}
              >
                {p}
              </button>
            ),
          )}

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Next page"
            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[#d4cfc7] bg-white px-2 font-bold text-brand-primary-dark transition hover:bg-brand-cream disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight size={13} />
          </button>
        </nav>
      ) : null}
    </div>
  );
}
