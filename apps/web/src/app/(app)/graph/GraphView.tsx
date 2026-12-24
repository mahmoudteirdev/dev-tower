"use client";

import { X } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Alert, Button, IconButton } from "@/components/ui";

export interface GraphRow {
  name: string;
  slug: string;
  hostKind: string;
  host: string | null;
  /** Hosts of the databases and caches it uses. */
  dbs: string[];
  services: string[];
  leak: boolean;
}

export interface GraphDb {
  host: string;
  name: string;
  provider: string;
  projects: { name: string; slug: string }[];
  keys: string[];
  shared: boolean;
  intentional: boolean;
  backup: string | null;
}

const FILTERS = ["All", "Issues only"] as const;

/** One strip per project, wired project → hosting → databases → services; click a database to trace it. */
export function GraphView({ rows, dbs: saved, initial }: { rows: GraphRow[]; dbs: Record<string, GraphDb>; initial: string | null }) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [sel, setSel] = useState<string | null>(initial);
  const [busy, startMark] = useTransition();
  // Shows the choice at once; goes back to what's saved if the server refuses it.
  const [dbs, showMark] = useOptimistic(saved, (now, m: { host: string; intentional: boolean }) => ({
    ...now,
    [m.host]: { ...now[m.host]!, shared: !m.intentional, intentional: m.intentional },
  }));
  const [error, setError] = useState("");
  const drawerRef = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const shared = Object.values(dbs).filter((d) => d.shared);
  const issue = (r: GraphRow) => r.leak || r.dbs.some((h) => dbs[h]?.shared);
  const shown = rows.filter((r) => filter === "All" || issue(r));
  const db = sel ? dbs[sel] : null;

  // Keep ?host= in the address so a selection can be shared or reloaded.
  useEffect(() => {
    const url = sel ? `/graph?host=${encodeURIComponent(sel)}` : "/graph";
    window.history.replaceState(null, "", url);
    if (sel) drawerRef.current?.querySelector<HTMLButtonElement>("button[aria-label='Close details']")?.focus();
  }, [sel]);

  function pick(host: string, from: HTMLElement | null) {
    opener.current = from;
    setError("");
    setSel((s) => (s === host ? null : host));
  }

  function close() {
    const host = sel;
    setSel(null);
    // The opener may have been re-rendered (e.g. after Mark intentional); fall back to the node.
    if (opener.current?.isConnected) opener.current.focus();
    else document.querySelector<HTMLElement>(`button[data-host="${CSS.escape(host ?? "")}"]`)?.focus();
  }

  function mark(host: string, intentional: boolean) {
    setError("");
    startMark(async () => {
      showMark({ host, intentional });
      const res = await fetch("/api/graph/intentional", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ host, intentional }),
      }).catch(() => null);
      if (!res?.ok) return setError(((await res?.json().catch(() => ({}))) as { error?: string } | undefined)?.error ?? "Couldn't save that.");
      startTransition(() => router.refresh());
    });
  }

  return (
    <>
      <PageHeader
        title={
          !rows.length ? "Nothing mapped yet"
          : shared.length === 1 ? `${shared[0]!.projects.length} projects share one database`
          : shared.length ? `${shared.length} databases are used by more than one project`
          : "No database is shared by accident"
        }
        subtitle={
          rows.length > 0 && <>{shared.length > 0 && "A migration in one project can break the others. "}Pick a database to trace who uses it.</>
        }
        actions={rows.length > 0 &&
          <div className="ui-row" role="group" aria-label="Filter graph">
            {FILTERS.map((f) => (
              <button key={f} type="button" className={filter === f ? "ui-chip is-on" : "ui-chip"} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f}
              </button>
            ))}
          </div>
        }
      />

      {rows.length === 0 ? (
        <p className="t-body" style={{ margin: 0 }}>Run <code className="dt-code">dt scan</code> in a project folder to map its hosting, databases and services.</p>
      ) : shown.length === 0 ? (
        <p className="t-body" style={{ margin: 0 }}>No issues: no leaks and no shared hosts.</p>
      ) : (
        <section aria-label="Dependency graph">
          <div className="dt-wires-head c-muted t-sm" aria-hidden>
            <span>Project</span>
            <span>Hosting</span>
            <span>Databases</span>
            <span>Services</span>
          </div>
          <ul className="strips">
            {shown.map((r) => {
              const dim = sel && !r.dbs.includes(sel);
              const sharedHere = r.dbs.some((h) => dbs[h]?.shared);
              const tone = r.leak ? " is-danger" : sharedHere ? " is-danger-soft" : "";
              return (
                <li key={r.slug} className={`strip dt-wires${tone}`} style={{ opacity: dim ? 0.4 : 1 }}>
                  <div>
                    <Link href={`/projects/${r.slug}`} className="strip-name ui-cell-link" title={r.name}>{r.name}</Link>
                    {r.leak && <div className="t-sm"><code className="dt-code">.env</code> isn&apos;t in <code className="dt-code">.gitignore</code></div>}
                  </div>
                  <span className="dt-edge" aria-hidden />
                  <div>
                    {r.hostKind}
                    <div className="t-sm c-muted ui-truncate" title={r.host ?? "Not known yet: deploy info wasn't found in the scan"}>{r.host ?? "Address unknown"}</div>
                  </div>
                  <span className={sharedHere ? "dt-edge is-shared" : "dt-edge"} aria-hidden />
                  <div className="ui-col" style={{ gap: 4 }}>
                    {r.dbs.length === 0 && <span className="c-muted">No database</span>}
                    {r.dbs.map((h) => {
                      const d = dbs[h]!;
                      const others = d.projects.filter((x) => x.slug !== r.slug).map((x) => x.name).join(", ");
                      return (
                        <button
                          key={h}
                          type="button"
                          className={sel === h ? "dt-wire-db is-on" : "dt-wire-db"}
                          aria-pressed={sel === h}
                          data-host={h}
                          onClick={(e) => pick(h, e.currentTarget)}
                        >
                          <span>{d.provider}</span>
                          <span className="t-codesm c-muted ui-truncate" title={h}>{d.name}</span>
                          {others && <span className="t-sm">{d.shared ? "Shared with" : "Shared on purpose with"} {others}</span>}
                        </button>
                      );
                    })}
                  </div>
                  <span className="dt-edge" aria-hidden />
                  <div className={r.services.length ? undefined : "c-muted"}>{r.services.join(", ") || "No services"}</div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {db && (
        <aside ref={drawerRef} className="ui-drawer" aria-label="Database details" onKeyDown={(e) => e.key === "Escape" && close()}>
          <div className="dt-panel-head">
            <h2 className="dt-panel-title ui-truncate" title={db.name}>{db.name}</h2>
            <span style={{ marginLeft: "auto" }}>
              <IconButton label="Close details" icon={<X className="dt-icon" aria-hidden />} onClick={close} />
            </span>
          </div>
          <div className="ui-col" style={{ padding: 16, gap: 16, overflowY: "auto" }}>
            {db.shared && (
              <Alert
                tone="danger"
                title={`Used by ${db.projects.length} projects`}
                body={`Give ${db.projects.at(-1)!.name} its own database, or mark this as intentional.`}
              />
            )}
            {db.intentional && (
              <Alert tone="ok" title="Shared on purpose" body="You marked this as intentional. A project that starts using it later brings the alert back." />
            )}
            {error && <Alert tone="danger" title="Couldn't save" body={error} />}
            <dl className="ui-dl">
              <dt>Provider</dt>
              <dd>{db.provider}</dd>
              <dt>Host</dt>
              <dd><code className="dt-code" style={{ wordBreak: "break-all" }}>{db.host}</code></dd>
              <dt>Last backup</dt>
              <dd>{db.backup ?? "None yet"}</dd>
            </dl>
            <div className="ui-col" style={{ gap: 8 }}>
              <h3 className="t-sub" style={{ margin: 0 }}>Connected projects</h3>
              {db.projects.map((p) => (
                <Link key={p.slug} href={`/projects/${p.slug}#env`}>{p.name}</Link>
              ))}
            </div>
            {db.keys.length > 0 && (
              <div className="ui-col" style={{ gap: 8 }}>
                <h3 className="t-sub" style={{ margin: 0 }}>Env keys that point here</h3>
                <div className="ui-row ui-wrap">
                  {db.keys.map((k) => (
                    <code key={k} className="dt-code">{k}</code>
                  ))}
                </div>
              </div>
            )}
            {(db.shared || db.intentional) && (
              <div className="ui-row ui-wrap">
                {db.shared ? (
                  <>
                    <Link className="dt-btn dt-btn-primary" href={`/projects/${db.projects.at(-1)!.slug}#env`}>
                      Give {db.projects.at(-1)!.name} its own
                    </Link>
                    <Button loading={busy} loadingLabel="Saving…" onClick={() => mark(db.host, true)}>Mark intentional</Button>
                  </>
                ) : (
                  <Button loading={busy} loadingLabel="Saving…" onClick={() => mark(db.host, false)}>Mark as a problem again</Button>
                )}
              </div>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
