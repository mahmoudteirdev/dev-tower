/** Without these a production server would run with broken sign-in, or with a secret anyone can read in .env.example. */
function requireSettings() {
  if (process.env.NODE_ENV !== "production") return;
  const missing = ["BETTER_AUTH_SECRET", "VAULT_MASTER_KEY", "BETTER_AUTH_URL", "WEBAUTHN_RP_ID"].filter((name) => {
    const value = process.env[name];
    return !value || value.startsWith("replace-with-");
  });
  if (missing.length) throw new Error(`Dev Tower can't start: set ${missing.join(", ")} (see .env.example).`);
}

/** Runs once when the server starts: checks its settings, then closes the backups and restores a stopped server left "running". */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  requireSettings();
  const { closeInterruptedLater, failInterrupted } = await import("@/lib/backups");
  // Not awaited: an unreachable database must not stop the server from starting.
  void failInterrupted().catch((err) => console.error("[dev-tower] couldn't close interrupted backups", err instanceof Error ? err.message : err));
  // After a quick restart the last beat is still fresh, so look once more.
  closeInterruptedLater();
}
