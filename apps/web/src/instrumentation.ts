/** Runs once when the server starts: closes the backups and restores a stopped server left "running". */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { closeInterruptedLater, failInterrupted } = await import("@/lib/backups");
  // Not awaited: an unreachable database must not stop the server from starting.
  void failInterrupted().catch((err) => console.error("[dev-tower] couldn't close interrupted backups", err instanceof Error ? err.message : err));
  // After a quick restart the last beat is still fresh, so look once more.
  closeInterruptedLater();
}
