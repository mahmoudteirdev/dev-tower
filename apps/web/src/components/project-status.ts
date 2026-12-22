import type { ProjectRowData } from "./ProjectsTable";

/** The words people read for a project's status. */
export const STATUS_WORD: Record<string, string> = {
  LEAK: "Leak",
  "SHARED HOST": "Shared host",
  DRIFT: "Drift",
  STALE: "Backup stale",
  HEALTHY: "Healthy",
};

/** How its strip looks: a leak is filled red, other danger is tinted, then warn; nothing when it's in line. */
export function stripTone(r: ProjectRowData) {
  if (!needsYou(r)) return undefined;
  return r.status === "LEAK" ? "danger" : r.tone === "danger" ? "danger-soft" : "warn";
}

/** A failed last backup needs someone too, even while an older one is still fresh enough for "healthy". */
export function needsYou(r: ProjectRowData) {
  return r.status !== "HEALTHY" || !!r.lastBackup?.failed;
}
