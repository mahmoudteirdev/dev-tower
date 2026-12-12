# BackupRun

One backup job and its pipeline, from dump to every destination, so a developer sees exactly where it stopped.

- Pipeline order is fixed: dump → compress → encrypt (AES-256-GCM) → hash (SHA-256) → destinations (S3 / S3-compatible, Google Drive). Done steps in `ok` with a check; the failing step on `danger-soft` with the provider's error code.
- Badge: Verified (checksum and last restore drill passed), Running, Stale (older than schedule), Failed.
- Meta row in `code-sm`: size before → after, truncated hash, last restore drill.

Consumer provides: trigger (Nightly, On demand, Mobile), timestamp, per-step state, sizes, hash, drill result.
