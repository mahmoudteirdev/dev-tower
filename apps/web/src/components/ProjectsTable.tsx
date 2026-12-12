"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Button } from "@/components/ui";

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

type Filter = { label: string; test: (r: ProjectRowData) => boolean };

const OVERVIEW_FILTERS: Filter[] = [
  { label: "All", test: () => true },
  { label: "Healthy", test: (r) => r.status === "HEALTHY" },
  { label: "Issues", test: (r) => r.status !== "HEALTHY" },
];

const ALL_FILTERS: Filter[] = [
  { label: "All", test: () => true },
  { label: "Issues", test: (r) => r.status !== "HEALTHY" },
  { label: "Healthy", test: (r) => r.status === "HEALTHY" },
  { label: "Backup stale", test: (r) => r.status === "STALE" || !!r.lastBackup?.failed },
];

/**
 * Projects table with filter chips and a name filter. `overview` is the
 * Command Center's; `all` (the Projects page) adds counts, a hosting filter
 * and the Env keys and Drift columns.
 */
export function ProjectsTable({ rows, variant }: { rows: ProjectRowData[]; variant: "overview" | "all" }) {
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
    <>
      <div className="dt-panel-head" style={{ flexWrap: "wrap" }}>
        {!full && <h2 className="dt-panel-title">Projects</h2>}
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
          <table className="ui-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Hosting</th>
                <th>Databases</th>
                {full ? (
                  <>
                    <th>Env keys</th>
                    <th>Drift</th>
                  </>
                ) : (
                  <th>Services</th>
                )}
                <th>Last backup</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.slug}>
                  <td>
                    <Link href={`/projects/${r.slug}`} className="t-code ui-cell-link" title={r.name}>
                      {r.name}
                    </Link>
                  </td>
                  <td>{r.hosting}</td>
                  <td className="t-sm">{r.databases.join(", ") || "—"}</td>
                  {full ? (
                    <>
                      <td className="t-code">{r.keyCount}</td>
                      <td className={r.driftCount ? "t-sm c-warn" : "t-sm c-muted"}>
                        {r.driftCount ? `${r.driftCount} ${r.driftCount === 1 ? "key" : "keys"}` : "None"}
                      </td>
                    </>
                  ) : (
                    <td className="t-sm c-muted">{r.services.join(", ") || "—"}</td>
                  )}
                  <td className={r.lastBackup?.failed ? "t-codesm c-danger" : "t-codesm c-muted"}>
                    {r.lastBackup ? (
                      (r.lastBackup.failed ? "Failed · " : "") + r.lastBackup.when
                    ) : (
                      <span title="No backups have run for this project yet">—</span>
                    )}
                  </td>
                  <td>
                    <Badge tone={r.tone}>{r.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="ui-col" style={{ alignItems: "center", padding: "48px 24px", textAlign: "center" }}>
          <span className="t-sub">{q ? `No projects match “${q}”` : "No projects match"}</span>
          <span className="t-sm c-muted">
            Run <code className="dt-code">dt scan</code> in the folder that holds it, or clear the filter.
          </span>
          <Button size="sm" onClick={clear}>
            Clear filter
          </Button>
        </div>
      )}
    </>
  );
}
