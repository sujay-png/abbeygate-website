"use client";

import React, { useState } from "react";
import { Badge, Button, Card, Empty, SearchBox, Tabs } from "@/components/ui";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import { formatDateTime } from "@/lib/format";

export interface InboxRow {
  id: number;
  title: string;
  from: string;
  /** Small print under the title. */
  about: string;
  date: string;
  tab: string;
  badge: { label: string; tone: "warning" | "neutral" | "success" } | null;
}

export const NotConnected = () => (
  <Card>
    <Empty>
      <strong className="block text-brand-primary-dark">Not available yet</strong>
      Messages will appear here once this has been switched on for your website.
    </Empty>
  </Card>
);

export function InboxList({
  rows,
  tabs,
  noun,
  empty,
  onOpen,
}: {
  rows: InboxRow[];
  /** The first tab is open to begin with. */
  tabs: Array<{ id: string; label: string }>;
  noun: string;
  empty: string;
  onOpen: (id: number) => void;
}) {
  const [tab, setTab] = useState(tabs[0].id);
  const [search, setSearch] = useState("");
  const inTab = (id: string) => rows.filter((r) => id === "all" || r.tab === id);
  const q = search.trim().toLowerCase();
  const filtered = inTab(tab).filter((r) => !q || `${r.title} ${r.from} ${r.about}`.toLowerCase().includes(q));
  const pager = usePagination(filtered);

  return (
    <Card>
      <Tabs
        label={`Show ${noun}`}
        value={tab}
        onChange={(id) => {
          setTab(id);
          pager.setPage(1);
        }}
        tabs={tabs.map((t) => ({ ...t, count: inTab(t.id).length }))}
      />
      <div className="border-b border-brand-line px-5 py-4">
        <SearchBox
          label="Search"
          value={search}
          onChange={(value) => {
            setSearch(value);
            pager.setPage(1);
          }}
        />
      </div>
      {filtered.length === 0 ? (
        <Empty>{q ? "Nothing matches your search." : tab === tabs[0].id ? empty : `No ${noun} here.`}</Empty>
      ) : (
        <ul className="divide-y divide-brand-line">
          {pager.pageItems.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 hover:bg-brand-page">
              <div className="min-w-0 flex-1 basis-64">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="text-brand-primary-dark">{r.title}</strong>
                  {r.badge ? <Badge tone={r.badge.tone}>{r.badge.label}</Badge> : null}
                </div>
                <div className="mt-0.5 text-[15px]">{r.from}</div>
                <div className="truncate text-sm text-brand-grey">{r.about}</div>
              </div>
              <span className="text-sm text-brand-grey">{formatDateTime(r.date)}</span>
              <Button aria-label={`Open ${r.title}`} onClick={() => onOpen(r.id)}>
                Open
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Pagination pager={pager} noun={noun} />
    </Card>
  );
}
