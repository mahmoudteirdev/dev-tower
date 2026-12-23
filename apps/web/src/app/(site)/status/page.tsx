import type { Metadata } from "next";
import { Strip, StripList } from "@/components/ui";
import { backupServer } from "@/lib/backups";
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
  const { reachable } = await backupServer();
  return [
    { name: "Web app and API", detail: "Sign-in, the vault, the CLI, the phone app and MCP", state: "OPERATIONAL" },
    { name: "Database", detail: "Projects, the encrypted vault and the audit log", state: db === "DOWN" ? "DOWN" : ms > 2000 ? "DEGRADED" : "OPERATIONAL", note: db === "DOWN" ? "Not answering" : ms > 2000 ? "Slow to answer" : undefined },
    {
      name: "Backups",
      detail: "Dumps, encryption, uploads and restore drills",
      state: db === "DOWN" || !reachable ? "DOWN" : stuck ? "DEGRADED" : "OPERATIONAL",
      note: db === "DOWN" ? "Can’t run without the database" : !reachable ? "The backup server isn’t answering" : stuck ? "A backup has been running for over 2 hours" : undefined,
    },
  ];
}

const WORD: Record<State, { text: string; className: string; tone?: "warn" | "danger-soft" }> = {
  OPERATIONAL: { text: "Working", className: "c-ok" },
  DEGRADED: { text: "Slow", className: "c-warn", tone: "warn" },
  DOWN: { text: "Down", className: "c-danger", tone: "danger-soft" },
};

export default async function StatusPage() {
  const services = await check();
  const worst: State = services.some((s) => s.state === "DOWN") ? "DOWN" : services.some((s) => s.state === "DEGRADED") ? "DEGRADED" : "OPERATIONAL";
  const at = new Date().toISOString().slice(11, 16);
  const headline = { OPERATIONAL: "Everything is working", DEGRADED: "Something is slow", DOWN: "Something is down" }[worst];

  return (
    <div className="s-wrap s-page" style={{ gap: 48 }}>
      <div className="ui-col" style={{ gap: 24 }}>
        <div className="ui-col" style={{ gap: 8 }}>
          <h1 className="t-title">{headline}</h1>
          <p className="c-muted" style={{ margin: 0 }}>Checked at {at} UTC. Refreshed every minute.</p>
        </div>
        <StripList label="Services" columns="minmax(0, 1fr) minmax(0, 2fr) auto" narrow="minmax(0, 1fr) auto">
          {services.map((s) => (
            <Strip key={s.name} tone={WORD[s.state].tone}>
              <span className="strip-name">{s.name}</span>
              <span>{s.note ?? s.detail}</span>
              <span className={WORD[s.state].className} style={{ fontWeight: 600 }}>{WORD[s.state].text}</span>
            </Strip>
          ))}
        </StripList>
      </div>
      <p className="s-text">
        If Dev Tower is down, your apps keep running: it sits beside your stack, not in front of it. This page is checked by Dev Tower itself, so a full outage takes it down too.
      </p>
      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">Past incidents</h2>
        <p className="s-text">No incidents recorded yet.</p>
      </section>
    </div>
  );
}
