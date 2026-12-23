/** Starts a backup of every linked database, or of one job's. */
export async function startBackup(jobId?: string) {
  const res = await fetch("/api/backups/run", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(jobId ? { jobId } : {}),
  });
  const data = (await res.json().catch(() => ({}))) as { runIds?: string[]; error?: string };
  return res.ok ? { runIds: data.runIds ?? [] } : { error: data.error ?? "Couldn't start the backup." };
}
