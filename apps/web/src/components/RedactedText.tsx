import { Fragment } from "react";

const TOKEN = /\[REDACTED(?::([A-Za-z0-9_]+))?(?:_[A-Z_]+)?\]/g;

/** Text from the Secret Redactor, with each `[REDACTED:KEY]` shown as a `dt-redact` chip naming the key. */
export function RedactedText({ text }: { text: string }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    out.push(text.slice(last, m.index));
    out.push(
      <span key={m.index} className="dt-redact">
        {m[1] ? `REDACTED:${m[1]}` : "REDACTED"}
      </span>,
    );
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return <>{out.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</>;
}
