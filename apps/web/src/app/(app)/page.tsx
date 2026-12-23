import { CommandCenterView } from "@/components/CommandCenterView";
import { FirstRun } from "@/components/FirstRun";
import { requireWorkspace } from "@/lib/access";
import prisma from "@/lib/db";
import { firstRunState } from "@/lib/first-run";
import { atLeast } from "@/lib/members";
import { scanCommand } from "@/lib/scan-command";
import { loadWorkspace, projectRow } from "@/lib/workspace";

const HOSTED = "https://dev-tower.vercel.app";

export default async function CommandCenterPage() {
  const { user, workspace } = await requireWorkspace();
  const ws = await loadWorkspace(workspace.id);
  // Client viewers get counts, never key names.
  const viewer = !atLeast(workspace.role, "DEVELOPER");
  // Nothing was ever scanned here (archived projects count): show how to start instead of zeros.
  if (!viewer && !ws.projects.length && !(await prisma.project.count({ where: { workspaceId: workspace.id } }))) {
    const origin = process.env.BETTER_AUTH_URL || process.env.NEXT_PUBLIC_APP_URL || HOSTED;
    return (
      <FirstRun
        initial={await firstRunState(user.id, workspace.id)}
        login={origin === HOSTED ? "dt login" : `dt login --api ${origin}`}
        scan={scanCommand(workspace)}
        workspace={workspace.kind === "PERSONAL" ? null : workspace.name}
      />
    );
  }
  return <CommandCenterView ws={{ ...ws, rows: ws.projects.map(projectRow) }} viewer={viewer} scan={scanCommand(workspace)} />;
}
