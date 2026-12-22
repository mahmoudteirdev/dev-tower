import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { plural } from "@/components/project-issues";
import { Alert } from "@/components/ui";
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
  const card = (c: typeof view.s3) => ({
    state: c.state, bucket: c.bucket, region: c.region, endpoint: c.endpoint, accessKey: c.accessKey, email: c.email, testError: c.testError,
    stored: `${plural(c.snapshots, "snapshot")}, ${formatBytes(c.bytes)}`,
    tested: c.testedAt && formatWhen(c.testedAt, now),
    ended: c.expiredAt && formatWhen(c.expiredAt, now),
  });
  const mine = [
    view.s3.state === "CONNECTED" && (view.s3.endpoint ? "S3-compatible bucket" : "S3 bucket"),
    view.drive.state === "CONNECTED" && "Google Drive",
  ].filter(Boolean);
  const onServer = view.server.map((name) => (name === "Local folder" ? "local folder" : name));
  const server = !view.own && onServer.length > 0;
  const title = mine.length ? `Backups go to your ${mine.join(" and ")}` : server ? `Backups go to this server’s ${onServer.join(" and ")}` : "Backups have nowhere to go";
  const subtitle = server ? "Whoever runs this server controls it. Connect your own and new backups go only there."
    : mine.length ? undefined
    : view.own ? "Reconnect Google Drive or connect S3." : "Connect S3 or Google Drive.";

  return (
    <>
      <SettingsTabs active="storage" />
      <PageHeader title={title} subtitle={subtitle} />
      {result ? (
        <Alert tone={result.tone} title={result.title} body={result.body} />
      ) : !kit?.confirmedAt && (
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
        server={onServer}
        googleReady={view.googleReady}
        s3={card(view.s3)}
        drive={card(view.drive)}
      />

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">Schedule and retention</h2>
        <dl className="ui-dl t-body">
          <dt>Schedule</dt>
          <dd>None. Backups run when you start them.</dd>
          <dt>Keep</dt>
          <dd>Everything. Dev Tower never deletes old backups.</dd>
          <dt>Restore drills</dt>
          <dd>
            They run when you start them.
            {drills.length > 0 && <> <span className={passed === drills.length ? "c-ok" : "c-danger"}>{passed} of {drills.length} passed</span> in the last 30 days.</>}
          </dd>
        </dl>
      </section>
    </>
  );
}
