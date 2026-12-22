"use client";

import { AppWindow, Database, Globe, X } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Alert, Badge, Button, IconButton } from "@/components/ui";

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
  kind: string;
  provider: string;
  projects: { name: string; slug: string }[];
  keys: string[];
  shared: boolean;
  intentional: boolean;
  backup: string | null;
}

const FILTERS = ["All", "Issues only"] as const;

/** Project → hosting → databases → services; click a database to trace it. */
export function GraphView({ rows, dbs, initial }: { rows: GraphRow[]; dbs: Record<string, GraphDb>; initial: string | null }) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [sel, setSel] = useState<string | null>(initial);
  const [busy, setBusy] = useState(false);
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
    else document.querySelector<HTMLElement>(`button.dt-node[data-host="${CSS.escape(host ?? "")}"]`)?.focus();
  }

  async function mark(intentional: boolean) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/graph/intentional", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ host: sel, intentional }),
    });
    setBusy(false);
    if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Couldn't save that.");
    router.refresh();
  }

  return (
    <>
      <div className="ui-row ui-wrap" style={{ justifyContent: "space-between", gap: 16 }}>
        <div className="ui-col" style={{ gap: 2 }}>
          <h1 className="t-title">Dependency graph</h1>
          <span className="t-sm c-muted">Project → Hosting → Database → Service · click a database to trace it</span>
        </div>
        <div className="ui-row" role="group" aria-label="Filter graph">
          {FILTERS.map((f) => (
            <button key={f} type="button" className={filter === f ? "ui-chip is-on" : "ui-chip"} aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {shared.map((d) => (
        <Alert
          key={d.host}
          tone="danger"
          title={<>Shared host · <code className="dt-code">{d.host}</code></>}
          body={`${d.projects.length} projects use the same database. A migration in one can break the others.`}
          action={<Button size="sm" onClick={(e) => pick(d.host, e.currentTarget)}>Trace</Button>}
        />
      ))}

      {rows.length === 0 ? (
        <p className="t-sm c-muted">No projects yet. Run dt scan in a project folder to map its hosting, databases and services.</p>
      ) : shown.length === 0 ? (
        <p className="t-sm c-muted">No issues: no leaks and no shared hosts.</p>
      ) : (
        <section className="ui-sunken ui-scroll" style={{ padding: 16 }} aria-label="Dependency graph">
          <div className="dt-graph-row" aria-hidden>
            <span className="t-label c-muted">PROJECT</span>
            <span />
            <span className="t-label c-muted">HOSTING</span>
            <span />
            <span className="t-label c-muted">DATABASES</span>
            <span />
            <span className="t-label c-muted">SERVICES</span>
          </div>
          <ul className="ui-col" style={{ listStyle: "none", margin: 0, padding: 0, gap: 16 }}>
            {shown.map((r) => {
              const dim = sel && !r.dbs.includes(sel);
              return (
                <li key={r.slug} className="dt-graph-row" style={{ opacity: dim ? 0.4 : 1 }}>
                  <Link href={`/projects/${r.slug}`} className="dt-node" style={{ textDecoration: "none" }}>
                    <span className="dt-node-kind"><AppWindow className="dt-icon" aria-hidden />APP{r.leak && <Badge tone="danger">LEAK</Badge>}</span>
                    <span className="dt-node-name" title={r.name}>{r.name}</span>
                  </Link>
                  <span className="dt-edge" />
                  <div className="dt-node">
                    <span className="dt-node-kind"><Globe className="dt-icon" aria-hidden />{r.hostKind}</span>
                    <span className="dt-node-name" title={r.host ?? "Not known yet: deploy info wasn't found in the scan"}>{r.host ?? "—"}</span>
                  </div>
                  <span className={r.dbs.some((h) => dbs[h]?.shared) ? "dt-edge is-shared" : "dt-edge"} />
                  <div className="dt-col">
                    {r.dbs.length === 0 && <span className="t-sm c-muted">None</span>}
                    {r.dbs.map((h) => {
                      const d = dbs[h]!;
                      return (
                        <button
                          key={h}
                          type="button"
                          className={["dt-node", sel === h && "is-selected", d.shared && "is-shared"].filter(Boolean).join(" ")}
                          aria-pressed={sel === h}
                          data-host={h}
                          aria-label={`${d.name}, ${d.provider}${d.shared ? `, shared by ${d.projects.length} projects` : ""}`}
                          onClick={(e) => pick(h, e.currentTarget)}
                        >
                          <span className="dt-node-kind"><Database className="dt-icon" aria-hidden />{d.kind}</span>
                          <span className="dt-node-name" title={h}>{d.name}</span>
                          {d.shared && <Badge tone="danger">SHARED · {d.projects.length}</Badge>}
                        </button>
                      );
                    })}
                  </div>
                  <span className="dt-edge" />
                  <div className="ui-row ui-wrap">
                    {(r.services.length ? r.services : ["None"]).map((s) => (
                      <Badge key={s} tone="plain">{s}</Badge>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {db && (
        <aside ref={drawerRef} className="ui-drawer" aria-label="Database details" onKeyDown={(e) => e.key === "Escape" && close()}>
          <div className="dt-panel-head">
            <Database className="dt-icon" aria-hidden />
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
            <dl className="dt-dl t-sm">
              <dt className="c-muted">Provider</dt>
              <dd>{db.provider}</dd>
              <dt className="c-muted">Host</dt>
              <dd><code className="dt-code" style={{ wordBreak: "break-all" }}>{db.host}</code></dd>
              <dt className="c-muted">Region</dt>
              <dd title="Dev Tower doesn't read regions from providers yet">—</dd>
              <dt className="c-muted">Size</dt>
              <dd title="Dev Tower doesn't read database sizes from providers yet">—</dd>
              <dt className="c-muted">Last backup</dt>
              <dd>{db.backup ?? "None yet"}</dd>
            </dl>
            <div className="ui-col" style={{ gap: 8 }}>
              <span className="t-label c-muted">Connected projects</span>
              {db.projects.map((p) => (
                <Link key={p.slug} href={`/projects/${p.slug}#env`} className="ui-card ui-row" style={{ padding: "8px 12px" }}>
                  <code className="t-code">{p.name}</code>
                  <span className="t-sm c-muted" style={{ marginLeft: "auto" }}>Env →</span>
                </Link>
              ))}
            </div>
            {db.keys.length > 0 && (
              <div className="ui-col" style={{ gap: 8 }}>
                <span className="t-label c-muted">Referenced by env keys</span>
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
                    <Button loading={busy} loadingLabel="Saving…" onClick={() => mark(true)}>Mark intentional</Button>
                  </>
                ) : (
                  <Button loading={busy} loadingLabel="Saving…" onClick={() => mark(false)}>Mark as a problem again</Button>
                )}
              </div>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
