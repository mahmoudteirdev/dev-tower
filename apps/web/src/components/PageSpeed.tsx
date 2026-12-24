"use client";

import { SpeedInsights } from "@vercel/speed-insights/next";
import type { ComponentProps } from "react";

type BeforeSend = NonNullable<ComponentProps<typeof SpeedInsights>["beforeSend"]>;

/** The only pages measured. invite, recover and cli/approve stay out: their links are secret. */
const MEASURED =
  /^\/($|(alerts|backups|costs|docs|graph|kit|mcp|onboarding|pricing|privacy|product|projects|security|session-ended|settings|sign-in|status)(\/|$))/;

/** Keeps project names, run ids and everything after "?" out of what's sent to Vercel. */
const hidePrivate: BeforeSend = (event) => {
  const { origin, pathname } = new URL(event.url);
  if (!MEASURED.test(pathname)) return null;
  const path = pathname
    .replace(/^\/projects\/[^/]+/, "/projects/[slug]")
    .replace(/^\/backups\/runs\/[^/]+/, "/backups/runs/[id]");
  // The route goes out too and can't be changed here. On a page that doesn't exist it's the raw address.
  if (event.route && event.route !== path) return null;
  return { ...event, url: origin + path };
};

/** Vercel Speed Insights: how fast pages open for real visitors. */
export function PageSpeed() {
  return (
    // Fixed addresses: Vercel answers them before proxy.ts, which sends signed-out visitors to sign-in.
    <SpeedInsights
      beforeSend={hidePrivate}
      scriptSrc={process.env.NODE_ENV === "production" ? "/_vercel/speed-insights/script.js" : undefined}
      endpoint="/_vercel/speed-insights/vitals"
    />
  );
}
