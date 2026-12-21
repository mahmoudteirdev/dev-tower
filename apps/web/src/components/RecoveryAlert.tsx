"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button } from "./ui";

/** On every page while a 72-hour recovery runs: whoever reads the email may not be the owner. */
export function RecoveryAlert({ readyAt }: { readyAt: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function cancel() {
    setBusy(true);
    const res = await fetch("/api/security/recovery/cancel", { method: "POST" }).catch(() => null);
    setFailed(!res?.ok);
    setBusy(false);
    if (res?.ok) router.refresh();
  }

  return (
    <div role="alert">
      <Alert
        tone="danger"
        title="Someone started a recovery of your account"
        body={
          failed
            ? "Couldn’t cancel it. Try again."
            : `On ${readyAt.slice(0, 16).replace("T", " ")} UTC it can remove every Passkey, 2FA app, session and token. If this wasn’t you, cancel it.`
        }
        action={<Button size="sm" variant="danger" loading={busy} loadingLabel="Cancelling…" onClick={() => void cancel()}>Cancel recovery</Button>}
      />
    </div>
  );
}
