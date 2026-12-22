import "server-only";

import { Resend } from "resend";

const TIMEOUT_MS = 10_000;

/**
 * "send": Resend delivers it. "log": development without a key, so the text goes to
 * the server log. "off": production that isn't set up; codes and links must never be
 * logged there, so whatever needs an email has to refuse.
 */
export function emailMode(): "send" | "log" | "off" {
  const production = process.env.NODE_ENV === "production";
  if (!process.env.RESEND_API_KEY) return production ? "off" : "log";
  // Without BETTER_AUTH_URL, links would be built from the request's Host header, which anyone can forge.
  return production && !(process.env.EMAIL_FROM && process.env.BETTER_AUTH_URL) ? "off" : "send";
}

/** The site's own address, for links in emails. */
export const linkOrigin = (request: Request) => new URL(process.env.BETTER_AUTH_URL || request.url).origin;

export interface Email {
  to: string;
  subject: string;
  paragraphs: string[];
  /** A one-time code, shown large. */
  code?: string;
  links?: { label: string; url: string }[];
}

/** Names of workspaces, people and devices are typed by users and land in other people's inboxes. */
const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function render({ subject, paragraphs, code, links = [] }: Email) {
  const p = (html: string) => `<p style="margin:0 0 16px">${html}</p>`;
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:32px 16px;background:#dfe7e7;color:#13262b;font:16px/1.5 -apple-system,'Segoe UI',Helvetica,Arial,sans-serif">
<div style="max-width:520px;margin:0 auto">
<p style="margin:0 0 16px;font-weight:600">Dev Tower</p>
<div style="padding:24px 24px 8px;background:#f8fafa">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${escape(subject)}</h1>
${paragraphs.map((text) => p(escape(text))).join("\n")}
${code ? p(`<strong style="font:600 32px/1.2 Consolas,Menlo,monospace;letter-spacing:4px">${escape(code)}</strong>`) : ""}
${links.map((l) => p(`<a href="${escape(l.url)}" style="color:#0d566e;font-weight:600">${escape(l.label)}</a>`)).join("\n")}
</div></div></body></html>`;
  const text = [...paragraphs, ...(code ? [code] : []), ...links.map((l) => `${l.label}: ${l.url}`)].join("\n\n");
  return { html, text };
}

/** Throws when the email wasn't handed over, so callers can say so instead of "sent". */
export async function sendEmail(email: Email) {
  const mode = emailMode();
  if (mode === "off") throw new Error("Email isn't set up on this server.");
  // Names can end up in the subject, which must stay on one line.
  const subject = email.subject.replace(/\s+/g, " ");
  const { html, text } = render({ ...email, subject });
  if (mode === "log") {
    console.info(`[dev-tower] Email to ${email.to} (not sent: no RESEND_API_KEY)\n${subject}\n${text}`);
    return;
  }
  try {
    // Resend's own test sender reaches only the address of the Resend account.
    const from = process.env.EMAIL_FROM || "Dev Tower <onboarding@resend.dev>";
    const message = { from, to: email.to, subject, html, text };
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send(message, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (error) throw new Error(`${error.name}: ${error.message}`);
  } catch (err) {
    console.error(`[dev-tower] Email not sent. ${err instanceof Error ? err.message : "Unknown error"}`);
    throw err;
  }
}
