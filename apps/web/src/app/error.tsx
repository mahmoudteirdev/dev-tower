"use client";

import { ErrorView } from "@/components/ErrorView";
import { PlainFrame } from "@/components/StatusPage";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <PlainFrame>
      <ErrorView error={error} retry={retry} />
    </PlainFrame>
  );
}
