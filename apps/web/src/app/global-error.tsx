"use client";

import "./globals.css";
import { ErrorView } from "@/components/ErrorView";
import { PlainFrame } from "@/components/StatusPage";

/** The root layout itself failed, so this brings its own document and styles. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <title>Something went wrong · Dev Tower</title>
        <PlainFrame>
          <ErrorView error={error} retry={retry} />
        </PlainFrame>
      </body>
    </html>
  );
}
