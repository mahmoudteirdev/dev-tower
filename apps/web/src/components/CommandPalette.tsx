"use client";

import { ChevronRight, FolderGit2, Search, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";

export interface Command {
  group: string;
  label: string;
  href: string;
  hint?: string;
  kind: "go" | "project";
}

const ICONS: Record<Command["kind"], LucideIcon> = { go: ChevronRight, project: FolderGit2 };

const noSubscribe = () => () => {};
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);

/**
 * ⌘K / Ctrl+K palette. Opens from anywhere; ↑↓ move, Enter opens, Esc closes.
 * A native <dialog> traps focus and returns it to the search button.
 */
export function CommandPalette({ commands }: { commands: Command[] }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const mac = useSyncExternalStore(noSubscribe, isMac, () => true);

  function openPalette() {
    setQuery("");
    setIndex(0);
    setOpen(true);
  }

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        setIndex(0);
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

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex(Math.min(active + 1, hits.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex(Math.max(active - 1, 0));
    } else if (e.key === "Enter" && hits[active]) {
      e.preventDefault();
      setOpen(false);
      router.push(hits[active].href);
    }
  }

  return (
    <>
      <button
        type="button"
        className="ui-search"
        aria-haspopup="dialog"
        aria-label="Search projects, keys and actions"
        onClick={openPalette}
      >
        <Search className="dt-icon" aria-hidden />
        <span className="ui-grow" style={{ textAlign: "left" }}>
          Search projects, keys, hosts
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
          <Search className="dt-icon c-muted" aria-hidden />
          <input
            ref={inputRef}
            className="ui-cmdk-input"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIndex(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Jump to a project, key, host or action"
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
                const Icon = ICONS[c.kind];
                return (
                  <Link
                    key={`${c.group}-${c.href}`}
                    id={`cmdk-item-${i}`}
                    href={c.href}
                    role="option"
                    aria-selected={i === active}
                    tabIndex={-1}
                    className={i === active ? "ui-cmdk-item is-on" : "ui-cmdk-item"}
                    // mousemove, not mouseenter: a pointer resting where the list opens must not pick an item.
                    onMouseMove={() => i !== active && setIndex(i)}
                    onClick={() => setOpen(false)}
                  >
                    <Icon className="dt-icon c-muted" aria-hidden />
                    <span className="ui-grow" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {c.label}
                    </span>
                    {c.hint && <span className="t-codesm c-subtle">{c.hint}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
          {hits.length === 0 && (
            <div className="ui-col" style={{ alignItems: "center", padding: "32px 16px", textAlign: "center", gap: 4 }}>
              <span className="t-sub">No results for “{query}”</span>
              <span className="t-sm c-muted">Try a project name or a page.</span>
            </div>
          )}
        </div>

        <div className="ui-row t-codesm c-muted" style={{ padding: "8px 16px", borderTop: "1px solid var(--line)", gap: 16 }}>
          <span>↑ ↓ move</span>
          <span>Enter open</span>
          <span>Esc close</span>
        </div>
      </dialog>
    </>
  );
}
