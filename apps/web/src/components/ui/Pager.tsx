"use client";

import { useRef, useState } from "react";
import { Button } from "./Button";

const PAGE_SIZE = 50;

/** Splits a long list into pages of 50. Pass the active filters as `filters`: changing them goes back to page one. */
export function usePages<T>(all: T[], filters = "") {
  const [at, setAt] = useState({ page: 0, filters });
  const last = Math.max(0, Math.ceil(all.length / PAGE_SIZE) - 1);
  if (at.filters !== filters) setAt({ page: 0, filters });
  const page = Math.min(at.page, last);
  return {
    rows: all.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE),
    pager: { page, last, total: all.length, onPage: (n: number) => setAt({ page: n, filters }) },
  };
}

export interface PagerProps {
  page: number;
  last: number;
  total: number;
  onPage: (page: number) => void;
  /** What the list holds, for screen readers: "Snapshots". */
  label: string;
  /** The most rows the server sends. When the list is that long, older rows aren't in it. */
  cap?: number;
}

/** Previous, Next and the range shown. Goes right after the table; nothing when one page holds it all. */
export function Pager({ page, last, total, onPage, label, cap }: PagerProps) {
  const ref = useRef<HTMLElement>(null);
  if (last === 0) return null;

  function go(n: number) {
    onPage(n);
    // Start the new page at its first row, for the eyes and for the keyboard.
    const table = ref.current?.previousElementSibling as HTMLElement | null;
    if (!table) return;
    table.tabIndex = -1;
    table.focus({ preventScroll: true });
    table.scrollIntoView({ block: "start" });
  }

  const from = page * PAGE_SIZE + 1;
  return (
    <nav ref={ref} className="ui-row ui-wrap" aria-label={`${label} pages`}>
      <Button size="sm" disabled={page === 0} onClick={() => go(page - 1)}>Previous</Button>
      <Button size="sm" disabled={page === last} onClick={() => go(page + 1)}>Next</Button>
      <span className="t-sm c-muted" role="status">
        {from} to {Math.min(from + PAGE_SIZE - 1, total)} of {total === cap ? "the newest " : ""}{total}
      </span>
    </nav>
  );
}
