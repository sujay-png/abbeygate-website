"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui";

export function usePagination<T>(items: T[], pageSize = 20) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pages);
  const start = (current - 1) * pageSize;
  return { page: current, pages, setPage, start, total: items.length, pageItems: items.slice(start, start + pageSize) };
}

export function Pagination({
  pager,
  noun,
}: {
  pager: Omit<ReturnType<typeof usePagination>, "pageItems"> & { pageItems: unknown[] };
  noun: string;
}) {
  if (pager.total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-brand-line px-5 py-3 text-[15px] text-brand-grey">
      <span className="tabular-nums">
        {pager.start + 1} to {pager.start + pager.pageItems.length} of {pager.total} {noun}
      </span>
      {pager.pages > 1 ? (
        <nav aria-label="Pages" className="flex items-center gap-3">
          <Button disabled={pager.page <= 1} onClick={() => pager.setPage(pager.page - 1)}>
            Previous
          </Button>
          <span className="tabular-nums">
            Page {pager.page} of {pager.pages}
          </span>
          <Button disabled={pager.page >= pager.pages} onClick={() => pager.setPage(pager.page + 1)}>
            Next
          </Button>
        </nav>
      ) : null}
    </div>
  );
}
