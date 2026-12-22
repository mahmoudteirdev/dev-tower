import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Alert, Panel } from "@/components/ui";
import { requireWorkspace } from "@/lib/access";
import prisma from "@/lib/db";
import { formatBytes } from "@/lib/format";
import { atLeast } from "@/lib/members";
import { storageView } from "@/lib/storage";
import { formatWhen } from "@/lib/workspace";
import { SettingsTabs } from "../SettingsTabs";
import { StorageCards } from "./StorageCards";

export const metadata = { title: "Storage · Dev Tower" };

const DAY_MS = 24 * 3600_000;

/** How connecting Google Drive went (?google=…), in words. */
const GOOGLE: Record<string, { tone: "ok" | "warn" | "danger"; title: string; body: string }> = {
  connected: { tone: "ok", title: "Google Drive connected", body: "A test file went there and came back. New backups go there too." },
  denied: { tone: "warn", title: "Google Drive wasn’t connected", body: "You closed or refused Google’s permission page. Nothing changed." },
  expired: { tone: "warn", title: "That Google sign-in expired", body: "It works once, for 10 minutes, in the same session and workspace. Start again below." },
  scope: { tone: "danger", title: "Google Drive needs one permission", body: "Leave “files created by this app” ticked on Google’s page. Dev Tower can’t see your other files." },
  "other-account": { tone: "danger", title: "That’s a different Google account", body: "Reconnect with the account shown below, so backups already there stay restorable. To switch accounts, disconnect first." },
  failed: { tone: "danger", title: "Google Drive didn’t work", body: "Google refused the connection or the test file. Nothing changed; try again." },
};

export default async function StoragePage({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const { workspace } = await requireWorkspace();
  if (!atLeast(workspace.role, "DEVELOPER")) notFound();
  const now = new Date();
  const [view, kit, drills, { google }] = await Promise.all([
    storageView(workspace.id),
    prisma.recoveryKit.findUnique({ where: { userId: workspace.ownerId }, select: { confirmedAt: true } }),
    prisma.restoreDrill.findMany({
      where: { target: "scratch", status: { not: "RUNNING" }, startedAt: { gte: new Date(now.getTime() - 30 * DAY_MS) }, run: { job: { project: { workspaceId: workspace.id } } } },
      select: { status: true },
    }),
    searchParams,
  ]);
  const passed = drills.filter((d) => d.status === "PASSED").length;
  const result = google ? GOOGLE[google] : undefined;
  const { expiredAt } = view.drive;
  const card = (c: typeof view.s3) => ({
    state: c.state, bucket: c.bucket, region: c.region, endpoint: c.endpoint, accessKey: c.accessKey, email: c.email, testError: c.testError,
    stored: `${c.snapshots} ${c.snapshots === 1 ? "snapshot" : "snapshots"} · ${formatBytes(c.bytes)}`,
    tested: c.testedAt && formatWhen(c.testedAt, now),
  });
  const others = view.s3.state === "CONNECTED";

  return (
    <>
      <PageHeader title="Settings" />
      <SettingsTabs active="storage" />
      {result && <Alert tone={result.tone} title={result.title} body={result.body} />}
      {expiredAt && (
        <Alert
          tone="danger"
          title={`Google Drive access ended ${formatWhen(expiredAt, now)}`}
          body={`New backups don’t reach it until you reconnect.${others ? " S3 keeps working." : " There’s no other storage connected."}`}
        />
      )}
      {!kit?.confirmedAt && (
        <Alert
          tone="vault"
          title="Save your Recovery Kit"
          body="Until then, only this server can open the files in your storage."
          action={<Link className="dt-btn dt-btn-sm" href="/backups/recovery-kit">{kit ? "Confirm kit" : "Create kit"}</Link>}
        />
      )}

      <StorageCards
        hasKit={!!kit?.confirmedAt}
        canEdit={atLeast(workspace.role, "ADMIN")}
        own={view.own}
        server={view.server}
        googleReady={view.googleReady}
        s3={card(view.s3)}
        drive={card(view.drive)}
      />

      <Panel title="Schedule and retention">
        <dl className="ui-dl" style={{ padding: 16 }}>
          <dt>Schedule</dt>
          <dd>None. Backups run when you start them.</dd>
          <dt>Keep</dt>
          <dd>Everything. Dev Tower never deletes old backups.</dd>
          <dt>Restore drills</dt>
          <dd>
            When you start them
            {drills.length > 0 && <> · <span className={passed === drills.length ? "c-ok" : "c-danger"}>{passed} / {drills.length} passed</span> in 30 days</>}
          </dd>
        </dl>
      </Panel>
    </>
  );
}
