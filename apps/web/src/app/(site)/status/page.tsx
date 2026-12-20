import type { Metadata } from "next";
import prisma from "@/lib/db";

export const metadata: Metadata = { title: "Status · Dev Tower" };
// Checked at most once a minute, so visitors don't each hit the database; nothing here is made up.
export const revalidate = 60;

type State = "OPERATIONAL" | "DEGRADED" | "DOWN";

/** A backup still RUNNING after this long has stopped somewhere. */
const STUCK_MS = 2 * 60 * 60 * 1000;

/** A database that doesn't answer in time counts as down, so the page never hangs. */
function within<T>(ms: number, work: Promise<T>) {
  return Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}

async function check(): Promise<{ name: string; detail: string; state: State; note?: string }[]> {
  const started = Date.now();
  let db: State = "OPERATIONAL";
  let stuck = 0;
  try {
    await within(5000, prisma.$queryRaw`select 1`);
    stuck = await within(5000, prisma.backupRun.count({ where: { status: "RUNNING", startedAt: { lt: new Date(started - STUCK_MS) } } }));
  } catch {
    db = "DOWN";
  }
  const ms = Date.now() - started;
  return [
    { name: "Web app and API", detail: "Sign-in, the vault, the CLI, the phone app and MCP", state: "OPERATIONAL" },
    { name: "Database", detail: "Projects, the encrypted vault and the audit log", state: db === "DOWN" ? "DOWN" : ms > 2000 ? "DEGRADED" : "OPERATIONAL", note: db === "DOWN" ? "Not answering" : ms > 2000 ? "Slow to answer" : undefined },
    {
      name: "Backups",
      detail: "Dumps, encryption, uploads and restore drills",
      state: db === "DOWN" ? "DOWN" : stuck ? "DEGRADED" : "OPERATIONAL",
      note: db === "DOWN" ? "Can’t run without the database" : stuck ? "A backup has been running for over 2 hours" : undefined,
    },
  ];
}

const BADGE: Record<State, string> = { OPERATIONAL: "dt-badge-ok", DEGRADED: "dt-badge-warn", DOWN: "dt-badge-danger" };

export default async function StatusPage() {
  const services = await check();
  const worst: State = services.some((s) => s.state === "DOWN") ? "DOWN" : services.some((s) => s.state === "DEGRADED") ? "DEGRADED" : "OPERATIONAL";
  const at = new Date().toISOString().slice(11, 16);
  const headline = { OPERATIONAL: "All systems operational", DEGRADED: "Some systems are slow", DOWN: "Something is down" }[worst];

  return (
    <div className="s-wrap" style={{ padding: "72px 24px" }}>
      <div className="ui-col" style={{ gap: 32, maxWidth: 880 }}>
        <div className="ui-col" style={{ gap: 12 }}>
          <span className="s-eyebrow">Status</span>
          <h1 className="s-h1" style={{ fontSize: 44 }}>{headline}</h1>
          <span className="t-sm c-muted">Checked at {at} UTC · refreshed every minute</span>
        </div>
        <p className="t-body c-muted" style={{ margin: 0 }}>
          If Dev Tower is down, your apps keep running. We sit beside your stack, not in front of it. This page checks Dev Tower from Dev Tower itself; outside monitoring and uptime history come later.
        </p>
        <div className="dt-panel">
          {services.map((s) => (
            <div key={s.name} className="s-status-row">
              <div className="ui-col" style={{ gap: 2, flex: 1, minWidth: 220 }}>
                <span className="t-sub">{s.name}</span>
                <span className="t-sm c-muted">{s.note ?? s.detail}</span>
              </div>
              <span className={`dt-badge ${BADGE[s.state]}`}>{s.state}</span>
            </div>
          ))}
        </div>
        <section className="ui-col" style={{ gap: 12 }}>
          <h2 className="t-heading">Past incidents</h2>
          <p className="t-body c-muted" style={{ margin: 0 }}>No incidents recorded yet.</p>
        </section>
      </div>
    </div>
  );
}
