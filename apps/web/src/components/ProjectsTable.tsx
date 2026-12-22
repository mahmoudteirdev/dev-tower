"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Badge, Button } from "@/components/ui";
import { needsYou, STATUS_WORD, stripTone } from "./project-status";

export interface ProjectRowData {
  slug: string;
  name: string;
  hosting: string;
  databases: string[];
  services: string[];
  keyCount: number;
  driftCount: number;
  lastBackup: { when: string; failed: boolean } | null;
  status: string;
  tone: "danger" | "warn" | "ok";
}

/** One thing a project needs, and where to deal with it. */
export interface ProjectIssue {
  text: ReactNode;
  action: string;
  href?: string;
}

type Filter = { label: string; test: (r: ProjectRowData) => boolean };

const OVERVIEW_FILTERS: Filter[] = [
  { label: "All", test: () => true },
  { label: "Needs you", test: needsYou },
  { label: "Healthy", test: (r) => !needsYou(r) },
];

const ALL_FILTERS: Filter[] = [
  { label: "All", test: () => true },
  { label: "Needs you", test: needsYou },
  { label: "Healthy", test: (r) => !needsYou(r) },
  { label: "Backup stale", test: (r) => r.status === "STALE" || !!r.lastBackup?.failed },
];

function Issues({ project, issues }: { project: string; issues: ProjectIssue[] }) {
  const [first] = issues;
  return (
    <div className="strip-why">
      <ul>
        {issues.map((x, i) => <li key={i}>{i > 0 && x.href ? <Link href={x.href}>{x.text}</Link> : x.text}</li>)}
      </ul>
      {first?.href && (
        <Link className="dt-btn dt-btn-sm" href={first.href}>
          {first.action}
          <span className="ui-sr-only"> for {project}</span>
        </Link>
      )}
    </div>
  );
}

/**
 * Projects as strips, with filter chips and a name filter. `overview` is the
 * Command Center's and says what each project needs; `all` (the Projects page)
 * adds counts, a hosting filter and the Env keys and Drift columns. The roles
 * are spelled out because narrow screens lay the rows out as grids.
 */
export function ProjectsTable({ rows, variant, issues = {} }: { rows: ProjectRowData[]; variant: "overview" | "all"; issues?: Record<string, ProjectIssue[]> }) {
  const full = variant === "all";
  const filters = full ? ALL_FILTERS : OVERVIEW_FILTERS;
  const hostings = ["Any", ...new Set(rows.map((r) => r.hosting).filter((h) => h !== "—"))];
  const [filter, setFilter] = useState("All");
  const [hosting, setHosting] = useState("Any");
  const [q, setQ] = useState("");

  const test = filters.find((f) => f.label === filter)!.test;
  const shown = rows.filter(
    (r) => test(r) && (hosting === "Any" || r.hosting === hosting) && r.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const filtered = filter !== "All" || hosting !== "Any" || q !== "";

  function clear() {
    setFilter("All");
    setHosting("Any");
    setQ("");
  }

  return (
    <section className="ui-col" style={{ gap: 12 }}>
      <div className="ui-row ui-wrap" style={{ gap: "8px 16px" }}>
        <div className="ui-row ui-wrap" role="group" aria-label="Filter projects">
          {filters.map((f) => (
            <button
              key={f.label}
              type="button"
              className={filter === f.label ? "ui-chip is-on" : "ui-chip"}
              aria-pressed={filter === f.label}
              onClick={() => setFilter(f.label)}
            >
              {f.label}
              {full && <span className="t-codesm c-muted">{rows.filter(f.test).length}</span>}
            </button>
          ))}
        </div>
        {full && hostings.length > 2 && (
          <div className="ui-row ui-wrap" role="group" aria-label="Filter by hosting">
            {hostings.map((h) => (
              <button
                key={h}
                type="button"
                className={hosting === h ? "ui-chip is-on" : "ui-chip"}
                aria-pressed={hosting === h}
                onClick={() => setHosting(h)}
              >
                {h}
              </button>
            ))}
          </div>
        )}
        <input
          className="dt-input"
          style={{ height: 28, width: 200 }}
          placeholder="Filter by name"
          aria-label="Filter by name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {filtered && shown.length > 0 && (
          <Button size="sm" variant="ghost" onClick={clear}>
            Clear filter
          </Button>
        )}
      </div>

      {shown.length > 0 ? (
        <div className="ui-scroll">
          <table className="ui-table is-strips" role="table" aria-label="Projects">
            <thead role="rowgroup">
              <tr role="row">
                {(full
                  ? ["Project", "Hosting", "Databases", "Env keys", "Drift", "Last backup", "Status"]
                  : ["Project", "Runs on", "Last backup", "Needs you"]
                ).map((h) => <th key={h} role="columnheader">{h}</th>)}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {shown.map((r) => {
                const waiting = needsYou(r);
                const tone = stripTone(r);
                const failed = !!r.lastBackup?.failed;
                return (
                  <tr key={r.slug} role="row" className={tone && `is-${tone}`}>
                    <td role="cell">
                      <Link href={`/projects/${r.slug}`} className="strip-name ui-cell-link" title={r.name}>
                        {r.name}
                      </Link>
                    </td>
                    {full ? (
                      <>
                        <td role="cell" data-label="Hosting">{r.hosting}</td>
                        <td role="cell" data-label="Databases">{r.databases.join(", ") || "—"}</td>
                        <td role="cell" data-label="Env keys">{r.keyCount}</td>
                        <td role="cell" data-label="Drift">
                          {r.driftCount ? `${r.driftCount} ${r.driftCount === 1 ? "key" : "keys"}` : "None"}
                        </td>
                      </>
                    ) : (
                      <td role="cell">{[r.hosting, ...r.databases, ...r.services].filter((x) => x !== "—").join(", ") || "—"}</td>
                    )}
                    <td role="cell" data-label="Last backup" className="c-muted">
                      {r.lastBackup ? (
                        (failed ? "Failed, " : "") + r.lastBackup.when
                      ) : (
                        <span title="No backups have run for this project yet">None yet</span>
                      )}
                    </td>
                    <td role="cell">
                      {issues[r.slug] ? (
                        <Issues project={r.name} issues={issues[r.slug]!} />
                      ) : (
                        <Badge tone={waiting && r.tone === "ok" ? "warn" : r.tone}>
                          {waiting && r.status === "HEALTHY" ? "Backup failed" : (STATUS_WORD[r.status] ?? r.status)}
                        </Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="ui-col" style={{ alignItems: "flex-start", gap: 8, padding: "16px 0" }}>
          <span className="t-sub">{q ? `No projects match “${q}”` : "No projects match"}</span>
          <span className="t-sm c-muted">
            Run <code className="dt-code">dt scan</code> in the folder that holds it, or clear the filter.
          </span>
          <Button size="sm" onClick={clear}>
            Clear filter
          </Button>
        </div>
      )}
    </section>
  );
}
