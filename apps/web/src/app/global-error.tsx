"use client";

import "./globals.css";
import { ErrorView } from "@/components/ErrorView";
import { PlainFrame } from "@/components/StatusPage";
import { themeScript } from "@/lib/theme";

/** The root layout itself failed, so this brings its own document and styles. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen">
        <title>Something went wrong · Dev Tower</title>
        <PlainFrame>
          <ErrorView error={error} retry={retry} />
        </PlainFrame>
      </body>
    </html>
  );
}
