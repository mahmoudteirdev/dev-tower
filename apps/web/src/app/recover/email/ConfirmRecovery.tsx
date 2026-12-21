"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button } from "@/components/ui";

/** A button, not the link itself: mail scanners open links, only a person presses this. */
export function ConfirmRecovery({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function confirm() {
    setBusy(true);
    setError(undefined);
    const res = await fetch("/api/recover/email/confirm", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (res.ok) return router.refresh();
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    setError(body.error ?? "Couldn’t confirm. Try again.");
    setBusy(false);
  }

  return (
    <>
      {error && <Alert tone="danger" title={error} />}
      <Button variant="primary" size="touch" loading={busy} loadingLabel="Starting…" onClick={() => void confirm()} style={{ width: "100%" }}>
        Confirm and start 72 hours
      </Button>
    </>
  );
}
