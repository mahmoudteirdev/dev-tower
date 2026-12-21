"use client";

import { useOffline } from "next/offline";
import { useState } from "react";
import { OfflineCard } from "./Offline";
import { StatusCard } from "./StatusPage";
import { Button } from "./ui";

/** What error.tsx shows: offline if that's the reason, else a 500 with the id our server log has too. */
export function ErrorView({ error, retry }: { error: unknown; retry: () => void }) {
  const offline = useOffline();
  const [at] = useState(() => new Date().toISOString().slice(0, 16).replace("T", " "));
  const digest = error && typeof error === "object" && "digest" in error ? String(error.digest) : null;
  if (offline) return <OfflineCard />;
  return (
    <StatusCard
      code="500"
      title="Something went wrong"
      body={`Dev Tower couldn’t load this page. The problem is on our side. Try again${digest ? ", and if it keeps happening, send us the reference below" : ""}.`}
      actions={
        <>
          <Button variant="primary" onClick={retry}>Try again</Button>
          {/* A full page load: the client router may be what failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="dt-btn" href="/">Go to Dev Tower</a>
        </>
      }
      reference={`${digest ? `ref: ${digest} · ` : ""}${at} UTC`}
    />
  );
}
