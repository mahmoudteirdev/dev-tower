import type { ReactNode } from "react";

/**
 * `dt-term`: read-only CLI output. Colour lines with spans:
 * `p` prompt, `d` dim, `ok`, `warn`, `err`, `v` vault.
 */
export function Terminal({ label, children }: { label: string; children: ReactNode }) {
  return (
    <pre className="dt-term" role="region" aria-label={label} tabIndex={0}>
      {children}
    </pre>
  );
}
