import { CommandCenterView } from "@/components/CommandCenterView";
import { requireWorkspace } from "@/lib/access";
import { atLeast } from "@/lib/members";
import { loadWorkspace, projectRow } from "@/lib/workspace";

export default async function CommandCenterPage() {
  const { workspace } = await requireWorkspace();
  const ws = await loadWorkspace(workspace.id);
  // Client viewers get counts, never key names.
  const viewer = !atLeast(workspace.role, "DEVELOPER");
  return <CommandCenterView ws={{ ...ws, rows: ws.projects.map(projectRow) }} viewer={viewer} />;
}
