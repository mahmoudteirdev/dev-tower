/** Without these a production server would run with broken sign-in, or with a secret anyone can read in .env.example. */
function requireSettings() {
  if (process.env.NODE_ENV !== "production") return;
  const needed = ["BETTER_AUTH_SECRET", "VAULT_MASTER_KEY"];
  // The backup server has no sign-in, so it needs no address.
  if (!process.env.BACKUP_ONLY) needed.push("BETTER_AUTH_URL", "WEBAUTHN_RP_ID");
  if (process.env.BACKUP_ONLY || process.env.BACKUP_SERVER_URL) needed.push("BACKUP_SERVER_SECRET");
  const missing = needed.filter((name) => {
    const value = process.env[name];
    return !value || value.startsWith("replace-with-");
  });
  if (missing.length) throw new Error(`Dev Tower can't start: set ${missing.join(", ")} (see .env.example).`);
}

/** Runs once when the server starts: checks its settings, then closes the backups and restores a stopped server left "running". */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  requireSettings();
  // With a separate backup server, that one does this.
  if (process.env.BACKUP_SERVER_URL) return;
  const { closeInterruptedLater, failInterrupted } = await import("@/lib/backups");
  // Not awaited: an unreachable database must not stop the server from starting.
  void failInterrupted().catch((err) => console.error("[dev-tower] couldn't close interrupted backups", err instanceof Error ? err.message : err));
  // After a quick restart the last beat is still fresh, so look once more.
  closeInterruptedLater();
}
