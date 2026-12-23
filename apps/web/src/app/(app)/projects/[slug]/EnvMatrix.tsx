"use client";

import { useEffect, useRef, useState } from "react";
import { StepUpDialog, stepUpRequest, type StepUpProof } from "@/components/StepUpDialog";
import { Badge, Button, Pager, usePages } from "@/components/ui";
import type { EnvName as Env, EnvRow } from "@/lib/workspace";

const ENVS: Env[] = ["local", "preview", "production"];
const MASK = "••••••••";

const STATUS = {
  same: { label: "Same", tone: "neutral", cell: "is-same", row: undefined },
  differs: { label: "Differs", tone: "warn", cell: "is-diff", row: "is-warn" },
  missing: { label: "Missing", tone: "danger", cell: "is-same", row: "is-danger-soft" },
} as const;

interface Revealed {
  key: string;
  values: Partial<Record<Env, string | null>>;
  until: number;
}

function secondsLeft(until: number) {
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

/**
 * Keys × local, preview, production and .env.example, masked. "Reveal" asks
 * for step-up, then shows that key's values for 30 s (counted from when they
 * arrive) and re-masks. Only one key is ever revealed.
 */
export function EnvMatrix({ projectId, rows, scanned }: { projectId: string; rows: EnvRow[]; scanned: Env[] }) {
  const [asking, setAsking] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<Revealed | null>(null);
  const [left, setLeft] = useState(0);
  const [announce, setAnnounce] = useState("");
  const paged = usePages(rows);
  const tableRef = useRef<HTMLTableElement>(null);
  // Where focus goes after the next render: the countdown after a reveal, Reveal after re-masking.
  const focusNext = useRef<string | null>(null);
  const exampleScanned = rows.some((r) => r.example);

  const differs = rows.filter((r) => r.status === "differs").length;
  const missing = rows.filter((r) => r.status === "missing").length;
  const summary =
    rows.length === 0 ? "No keys scanned"
    : differs || missing ? [differs && `${differs} ${differs === 1 ? "key differs" : "keys differ"}`, missing && `${missing} missing`].filter(Boolean).join(", ")
    : "Every key is the same in every environment";

  useEffect(() => {
    if (!focusNext.current) return;
    tableRef.current?.querySelector<HTMLElement>(focusNext.current)?.focus();
    focusNext.current = null;
  });

  useEffect(() => {
    if (!revealed) return;
    const tick = () => {
      const s = secondsLeft(revealed.until);
      setLeft(s);
      if (s > 0) return;
      // Re-mask: drop the values, say so once, and give focus back to the row's Reveal.
      if (tableRef.current?.contains(document.activeElement)) {
        focusNext.current = `[data-reveal="${CSS.escape(revealed.key)}"]`;
      }
      setRevealed(null);
      setAnnounce("Value hidden again");
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [revealed]);

  async function verify(proof: StepUpProof) {
    const key = asking!;
    const result = await stepUpRequest<{ values: Revealed["values"]; autoHideSeconds: number }>(
      "/api/vault/reveal",
      { projectId, key },
      proof,
    );
    if ("error" in result) return result;
    setAsking(null);
    setRevealed({ key, values: result.data.values, until: Date.now() + result.data.autoHideSeconds * 1000 });
    setAnnounce("Verified. You can reveal for 30 seconds.");
    // The Reveal button turns into the countdown; keep focus on that row.
    focusNext.current = "[data-countdown]";
  }

  function cell(row: EnvRow, env: Env) {
    if (!scanned.includes(env)) return { text: "—", cls: "is-same", title: `No ${env} environment scanned` };
    if (!row.has[env]) return { text: "—", cls: "is-missing", title: `Not set in ${env}` };
    if (revealed?.key === row.key) {
      const value = revealed.values[env];
      return value == null
        ? { text: "Decrypt failed", cls: "is-missing", title: undefined }
        : { text: value, cls: "", title: value };
    }
    return { text: MASK, cls: STATUS[row.status].cell, title: undefined };
  }

  return (
    <section className="ui-col" style={{ gap: 8 }}>
      <p className="t-sm c-muted" style={{ margin: 0 }}>{summary}.{rows.length > 0 && " Values stay masked until you verify."}</p>
      {rows.length === 0 ? (
        <p className="t-body" style={{ margin: 0 }}>
          Keys appear here after <code className="dt-code">dt scan</code> reads this project&apos;s .env files.
        </p>
      ) : (
        <div className="ui-scroll">
          <table className="ui-table is-strips dt-diff" role="table" aria-label="Env keys" ref={tableRef}>
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader">Key</th>
                {ENVS.map((env) => (
                  <th key={env} role="columnheader">{env}</th>
                ))}
                <th role="columnheader">.env.example</th>
                <th role="columnheader">Status</th>
                <th role="columnheader">
                  <span className="ui-sr-only">Reveal</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {paged.rows.map((row) => {
                const s = STATUS[row.status];
                const open = revealed?.key === row.key;
                return (
                  <tr key={row.key} role="row" className={s.row}>
                    <td role="cell" className="dt-diff-key" title={row.key} dir="ltr">
                      {row.key}
                    </td>
                    {ENVS.map((env) => {
                      const c = cell(row, env);
                      return (
                        <td key={env} role="cell" data-label={env} className={c.cls} title={c.title} dir="ltr">
                          {open ? <span className="dt-diff-value">{c.text}</span> : c.text}
                        </td>
                      );
                    })}
                    <td
                      role="cell"
                      data-label=".env.example"
                      className={!exampleScanned || row.example ? "is-same" : "is-missing"}
                      title={exampleScanned ? undefined : "No .env.example scanned"}
                    >
                      {row.example ? "set" : "—"}
                    </td>
                    <td role="cell">
                      <Badge tone={s.tone}>{s.label}</Badge>
                    </td>
                    <td role="cell" className="dt-diff-action">
                      {open ? (
                        <span className="t-sm" tabIndex={-1} data-countdown>
                          re-masks in {left} s
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="lock"
                          data-reveal={row.key}
                          aria-label={`Reveal ${row.key}`}
                          onClick={() => setAsking(row.key)}
                        >
                          Reveal
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager {...paged.pager} label="Env keys" />
      <span className="ui-sr-only" aria-live="polite">
        {announce}
      </span>
      <StepUpDialog
        open={asking !== null}
        onClose={() => setAsking(null)}
        reason={`Revealing ${asking ?? ""}`}
        onVerify={verify}
      />
    </section>
  );
}
