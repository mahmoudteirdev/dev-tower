"use client";

import { useState } from "react";
import { Alert, Button } from "@/components/ui";

export function AcceptInvite({ token, workspace }: { token: string; workspace: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function accept() {
    setBusy(true);
    setError(undefined);
    const res = await fetch("/api/invites/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }) });
    if (!res.ok) {
      setBusy(false);
      setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work. Try again.");
      return;
    }
    // A full load: the whole shell (switcher, nav, projects) changes workspace.
    window.location.assign(new URL("/", window.location.origin));
  }

  return (
    <>
      {error && <Alert tone="danger" title={error} />}
      <Button variant="primary" size="touch" loading={busy} loadingLabel="Joining…" onClick={accept}>Join {workspace}</Button>
    </>
  );
}
