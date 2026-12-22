"use client";

import { useState } from "react";
import { Alert, Button } from "@/components/ui";

/** A button, not the link itself: a mail scanner opening the link would cancel the owner's own recovery. */
export function CancelRecovery({ token }: { token: string }) {
  const [state, setState] = useState<"ask" | "busy" | "failed" | "cancelled" | "nothing">("ask");

  async function cancel() {
    setState("busy");
    try {
      const res = await fetch("/api/recover/email/cancel", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (!res.ok) return setState("failed");
      setState(((await res.json()) as { cancelled: boolean }).cancelled ? "cancelled" : "nothing");
    } catch {
      setState("failed");
    }
  }

  if (state === "cancelled") {
    return (
      <div role="status" className="ui-narrow">
        <h1 className="t-title">Recovery cancelled</h1>
        <p>Nothing changed on your account. Anyone who knows your email can ask for a recovery, so a request alone doesn’t mean someone got in.</p>
      </div>
    );
  }
  if (state === "nothing") {
    return (
      <div role="status" className="ui-narrow">
        <h1 className="t-title">Nothing to cancel</h1>
        <p>This link isn’t valid, or the recovery already finished.</p>
      </div>
    );
  }
  return (
    <>
      <h1 className="t-title">Cancel the recovery?</h1>
      <p>Your Passkeys and 2FA stay as they are. The link that starts or finishes the recovery stops working.</p>
      {state === "failed" && <Alert tone="danger" title="Couldn’t cancel. Try again." />}
      <Button variant="primary" size="touch" loading={state === "busy"} loadingLabel="Cancelling…" onClick={() => void cancel()} style={{ width: "100%" }}>
        Cancel the recovery
      </Button>
    </>
  );
}
