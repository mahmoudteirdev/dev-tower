"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { FirstRunState } from "@/lib/first-run";
import { CopyCommand } from "./CopyCommand";
import { Alert, Badge, Button, Steps } from "./ui";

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

/** Install, sign in, scan. Watches for the first scan and says what it found. */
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
      <h1 className="t-title">Map your first project</h1>

      <div className="ui-firstrun">
        <Steps label="First run" current={current} steps={steps.map((s, i) => ({ ...s, action: i < current ? <Badge tone="ok">Done</Badge> : undefined }))} />
      </div>

      <div role="status">
        {found ? (
          <Alert tone="ok" title={found.title} body={found.body} action={<Button size="sm" variant="primary" onClick={() => router.refresh()}>Open Command Center</Button>} />
        ) : (
          <p className="t-body c-muted" style={{ margin: 0 }}>Waiting for your first scan… this page updates by itself.</p>
        )}
      </div>
    </div>
  );
}
