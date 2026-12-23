"use client";

import { MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";

export interface Command {
  group: string;
  label: string;
  hint?: string;
  /** Where it goes, or what it does. */
  href?: string;
  /** Resolves with something to tell the person, which keeps the palette open, or nothing when it's done. */
  run?: () => Promise<string | void>;
}

const noSubscribe = () => () => {};
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/**
 * ⌘K / Ctrl+K palette. Opens from anywhere; ↑↓ move, Enter opens or runs, Esc closes.
 * A native <dialog> traps focus and returns it to the search button.
 */
export function CommandPalette({ commands }: { commands: Command[] }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const mac = useSyncExternalStore(noSubscribe, isMac, () => true);

  function openPalette() {
    setQuery("");
    setIndex(0);
    setMessage("");
    setOpen(true);
  }

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setIndex(0);
        setMessage("");
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const q = query.trim().toLowerCase();
  const hits = commands.filter((c) => !q || c.label.toLowerCase().includes(q) || c.group.toLowerCase().includes(q));
  const active = Math.min(index, Math.max(0, hits.length - 1));
  const groups = [...new Set(hits.map((c) => c.group))];

  async function pick(c: Command) {
    if (busy) return;
    if (c.href) {
      setOpen(false);
      return router.push(c.href);
    }
    setBusy(true);
    setMessage("");
    const said = await c.run!().catch(() => "That didn't work. Try again.");
    setBusy(false);
    if (said) setMessage(said);
    else setOpen(false);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex(Math.min(active + 1, hits.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex(Math.max(active - 1, 0));
    } else if (e.key === "Enter" && hits[active]) {
      e.preventDefault();
      void pick(hits[active]);
    }
  }

  return (
    <>
      <button
        type="button"
        className="ui-search"
        aria-haspopup="dialog"
        aria-label="Search projects and pages"
        onClick={openPalette}
      >
        <MagnifyingGlass className="dt-icon" aria-hidden />
        <span className="ui-grow" style={{ textAlign: "left" }}>
          Search projects and pages
        </span>
        <span className="ui-kbd">{mac ? "⌘K" : "Ctrl K"}</span>
      </button>

      <dialog
        ref={dialogRef}
        className="dt-dialog ui-cmdk"
        aria-label="Command palette"
        onClose={() => setOpen(false)}
        // A click on the backdrop lands on the <dialog> itself.
        onClick={(e) => e.target === e.currentTarget && setOpen(false)}
      >
        <div className="ui-row" style={{ padding: "12px 16px", borderBottom: "1px solid var(--line)", gap: 10 }}>
          <MagnifyingGlass className="dt-icon c-muted" aria-hidden />
          <input
            ref={inputRef}
            className="ui-cmdk-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
              setMessage("");
            }}
            onKeyDown={onKeyDown}
            placeholder="Project, page or action"
            aria-label="Search"
            role="combobox"
            aria-expanded="true"
            aria-controls="cmdk-list"
            aria-activedescendant={hits.length ? `cmdk-item-${active}` : undefined}
            autoComplete="off"
          />
          <span className="ui-kbd">Esc</span>
        </div>

        <div id="cmdk-list" role="listbox" aria-label="Results" className="ui-cmdk-list">
          {groups.map((group, g) => (
            <div key={group} role="group" aria-labelledby={`cmdk-g-${g}`}>
              <div id={`cmdk-g-${g}`} className="t-label c-muted" style={{ padding: "8px 12px 4px" }}>
                {group}
              </div>
              {hits.map((c, i) => {
                if (c.group !== group) return null;
                const item = {
                  id: `cmdk-item-${i}`,
                  role: "option",
                  "aria-selected": i === active,
                  tabIndex: -1,
                  className: i === active ? "ui-cmdk-item is-on" : "ui-cmdk-item",
                  // mousemove, not mouseenter: a pointer resting where the list opens must not pick an item.
                  onMouseMove: () => i !== active && setIndex(i),
                };
                return c.href ? (
                  <Link key={c.label} {...item} href={c.href} onClick={() => setOpen(false)}>
                    <span className="ui-grow" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {c.label}
                    </span>
                    {c.hint && <span className="t-codesm c-subtle">{c.hint}</span>}
                  </Link>
                ) : (
                  <button key={c.label} {...item} type="button" onClick={() => void pick(c)}>
                    {c.label}
                  </button>
                );
              })}
            </div>
          ))}
          {hits.length === 0 && (
            <div className="ui-col" style={{ alignItems: "center", padding: "32px 16px", textAlign: "center", gap: 4 }}>
              <span className="t-sub">No results for “{query}”</span>
              <span className="t-sm c-muted">Try a project name, a page or “backup”.</span>
            </div>
          )}
        </div>
        <p className="ui-cmdk-note" role="status">{busy ? "Working…" : message}</p>
      </dialog>
    </>
  );
}
