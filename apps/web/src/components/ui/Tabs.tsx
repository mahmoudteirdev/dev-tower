"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent, type ReactNode } from "react";

export interface TabItem {
  id: string;
  label: ReactNode;
}

export interface TabsProps {
  /** Shared with the matching TabPanels so tabs and panels can reference each other. */
  idPrefix: string;
  label: string;
  items: TabItem[];
  active: string;
  onChange: (id: string) => void;
}

/** In-page tabs (`ui-tabs`): `role="tablist"`, arrow keys move, Tab leaves the group. */
export function Tabs({ idPrefix, label, items, active, onChange }: TabsProps) {
  const listRef = useRef<HTMLDivElement>(null);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const i = items.findIndex((t) => t.id === active);
    const last = items.length - 1;
    const next =
      e.key === "ArrowRight" ? (i === last ? 0 : i + 1)
      : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    const id = items[next]!.id;
    onChange(id);
    listRef.current?.querySelector<HTMLElement>(`#${CSS.escape(`${idPrefix}-tab-${id}`)}`)?.focus();
  }

  return (
    <div ref={listRef} className="ui-tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {items.map((t) => {
        const selected = t.id === active;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${t.id}`}
            aria-controls={`${idPrefix}-panel-${t.id}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            className={selected ? "ui-tab is-active" : "ui-tab"}
            onClick={() => onChange(t.id)}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({
  idPrefix,
  id,
  active,
  children,
}: {
  idPrefix: string;
  id: string;
  active: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${id}`}
      aria-labelledby={`${idPrefix}-tab-${id}`}
      hidden={id !== active}
      tabIndex={0}
    >
      {children}
    </div>
  );
}

export interface RouteTabItem {
  id: string;
  label: ReactNode;
  href: string;
}

/** Route tabs (settings): links in a labelled nav, the current one `aria-current="page"`. */
export function RouteTabs({ label, items, active }: { label: string; items: RouteTabItem[]; active: string }) {
  return (
    <nav className="ui-tabs" aria-label={label}>
      {items.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          className={t.id === active ? "ui-tab is-active" : "ui-tab"}
          aria-current={t.id === active ? "page" : undefined}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
