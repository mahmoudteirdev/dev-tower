"use client";

import { useOffline } from "next/offline";
import type { ReactNode } from "react";
import { StatusCard } from "./StatusPage";
import { Alert, Button } from "./ui";

/** Next keeps retrying on its own; the browser's "online" event makes it check now. */
const checkNow = () => window.dispatchEvent(new Event("online"));

/** On top of an open page: what's on screen stays, with a note that it may be old. */
export function OfflineBanner() {
  if (!useOffline()) return null;
  return (
    <div role="status" className="ui-offline-banner">
      <Alert
        tone="warn"
        title="You’re offline"
        body="Showing what was already loaded. Changes and reveals won’t work until the connection is back."
        action={<Button size="sm" onClick={checkNow}>Try again</Button>}
      />
    </div>
  );
}

/** In place of a page that couldn't load. It opens by itself once the connection is back. */
export function OfflineCard() {
  return (
    <div className="ui-offline-card" role="status" style={{ display: "flex", justifyContent: "center", width: "100%" }}>
      <StatusCard
        code="—"
        title="You’re offline"
        body="Dev Tower can’t reach its servers. This page opens by itself when the connection is back."
        actions={<Button variant="primary" onClick={checkNow}>Try again</Button>}
      />
    </div>
  );
}

/** A loading state that says so when the wait is really a lost connection. */
export function OrOffline({ children }: { children: ReactNode }) {
  return useOffline() ? <OfflineCard /> : children;
}
