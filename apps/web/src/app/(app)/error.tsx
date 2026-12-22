"use client";

import { ErrorView } from "@/components/ErrorView";

/** One page failed: the rest of the app stays reachable from the sidebar. */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} />;
}
