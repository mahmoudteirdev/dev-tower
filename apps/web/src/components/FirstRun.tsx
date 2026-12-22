"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { FirstRunState } from "@/lib/first-run";
import { CopyCommand } from "./CopyCommand";
import { Alert, Badge, Button, Kpi, Steps } from "./ui";

const POLL_MS = 4000;

function Command({ help, command }: { help: ReactNode; command: string }) {
  return (
    <span className="ui-col" style={{ gap: 8 }}>
      <span>{help}</span>
      <span className="ui-row ui-wrap" style={{ gap: 8 }}>
        <code className="dt-term" style={{ flex: "1 1 200px", minWidth: 0, padding: "8px 12px" }}>{command}</code>
        <CopyCommand command={command} size="sm" />
      </span>
    </span>
  );
}

/** Web-FirstRun: install, sign in, scan. Watches for the first scan and says what it found. */
export function FirstRun({ initial, login, scan, workspace }: { initial: FirstRunState; login: string; scan: string; workspace: string | null }) {
  const router = useRouter();
  const [state, setState] = useState(initial);

  // Keeps going after the first project: a scan sends its projects one by one.
  useEffect(() => {
    let stopped = false;
    async function check() {
      if (document.visibilityState !== "visible") return;
      const res = await fetch("/api/workspaces/current/first-run").catch(() => null);
      if (res?.ok && !stopped) setState((await res.json()) as FirstRunState);
    }
    const timer = setInterval(() => void check(), POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  const { cli, found } = state;
  const current = found ? 3 : cli === "ACTIVE" ? 2 : cli === "ENDED" ? 1 : 0;
  const steps = [
    {
      name: "Install the CLI",
      help: (
        <Command
          help={<>It isn’t on npm yet: build it once in a clone of Dev Tower, then add the <code className="dt-code">dt</code> alias. <Link href="/docs">All the steps</Link></>}
          command="pnpm --filter @dev-tower/cli build"
        />
      ),
    },
    {
      name: "Sign the CLI in",
      help: (
        <Command
          help={cli === "ENDED" && !found ? "Your CLI was signed out or its token expired. Sign it in again." : "Opens a page here to approve this computer with your Passkey or 2FA."}
          command={login}
        />
      ),
    },
    {
      name: "Scan your projects folder",
      help: (
        <Command
          help={`Reads package.json, .env files, Prisma schemas, Vercel and Wrangler config. Values are encrypted when they arrive.${workspace ? ` This fills ${workspace}; without the option, projects go to Personal.` : ""}`}
          command={scan}
        />
      ),
    },
  ];

  return (
    <div className="ui-col" style={{ gap: 24, maxWidth: 980, width: "100%" }}>
      <div className="ui-col" style={{ gap: 6 }}>
        <span style={{ alignSelf: "flex-start" }}><Badge tone="ok">AAL2 · ACCOUNT SECURED</Badge></span>
        <h1 className="t-title">Map your first project</h1>
        <p className="t-body c-muted" style={{ margin: 0 }}>
          Dev Tower learns your stack from your code. Three steps, about two minutes.
        </p>
      </div>

      <div className="ui-firstrun">
        <Steps
          label="First run"
          current={current}
          steps={steps.map((s, i) => ({ ...s, action: <Badge tone={i < current ? "ok" : undefined}>{i < current ? "DONE" : "TO DO"}</Badge> }))}
        />
      </div>

      <div role="status">
        {found ? (
          <Alert tone="ok" title={found.title} body={found.body} action={<Button size="sm" variant="primary" onClick={() => router.refresh()}>Open Command Center</Button>} />
        ) : (
          <div className="dt-panel ui-row" style={{ gap: 12, padding: "12px 16px" }}>
            <span aria-hidden style={{ width: 10, height: 10, flex: "none", borderRadius: 999, background: "var(--beacon)" }} />
            <span className="t-sm">Waiting for your first scan… this page updates by itself.</span>
          </div>
        )}
      </div>

      {!found && (
        <div className="ui-kpis" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))" }}>
          <Kpi label="Projects" value="—" hint="After first scan" />
          <Kpi label="Databases" value="—" hint="After first scan" />
          <Kpi label="Backups" value="—" hint="Connect storage" href="/settings/storage" />
        </div>
      )}
    </div>
  );
}
