import "server-only";

import { COPILOT_TIMED_OUT, streamDevTowerCopilot } from "@dev-tower/ai";
import type { UIMessage } from "ai";
import { knownSecretsFor, resolveAiKey } from "./ai-keys";
import { createBackupRuns, describeRun } from "./backups";
import { destinationsFor } from "./storage";
import { copilotProjects } from "./copilot-context";
import prisma from "./db";
import { requireDeviceSignature } from "./device-proof";
import { formatBytes } from "./format";
import { atLeast } from "./members";
import type { requireMobile } from "./mobile";
import { SecurityGateError } from "./security-gate";
import { fingerprint, formatWhen } from "./workspace";

/** The phone's backup incident, "Run backup now" (Face ID, no 2FA: it reveals nothing) and Copilot. */

type Phone = Awaited<ReturnType<typeof requireMobile>>;

const PROVIDERS: Record<string, string> = { supabase: "Supabase", neon: "Neon" };
const ack = (n: number) => `Acknowledged backup #${n} on a phone`;
/** "02:05" in UTC, as the run log writes it. */
const utc = (d: Date) => d.toISOString().slice(11, 16);

async function project({ workspace }: Phone, slug: unknown, need: "VIEWER" | "DEVELOPER" = "VIEWER") {
  if (!atLeast(workspace.role, need)) throw new SecurityGateError("Viewers can't start backups.", 403, "FORBIDDEN");
  if (typeof slug !== "string") throw new SecurityGateError("Pick a project.", 400, "BAD_REQUEST");
  const p = await prisma.project.findFirst({ where: { slug, workspaceId: workspace.id, archivedAt: null } });
  if (!p) throw new SecurityGateError("Project not found.", 404, "NOT_FOUND");
  return p;
}

/** The project's latest backup run: what happened, each destination, and its timeline. */
export async function backupView(phone: Phone, slug: unknown) {
  const p = await project(phone, slug);
  const [db, run] = await Promise.all([
    prisma.projectResourceLink.findFirst({ where: { projectId: p.id, resource: { kind: "database" } }, include: { resource: true } }),
    prisma.backupRun.findFirst({ where: { job: { projectId: p.id } }, orderBy: { startedAt: "desc" }, include: { snapshots: true } }),
  ]);
  const dests = await destinationsFor(phone.workspace.id);
  const label = (target: string) => dests.find((d) => d.target === target)?.label ?? target;
  const acks = run
    ? await prisma.projectEvent.findMany({ where: { projectId: p.id, kind: "BACKUP", what: ack(run.number) }, orderBy: { createdAt: "asc" } })
    : [];

  return {
    project: { slug: p.slug, name: p.name },
    canRun: atLeast(phone.workspace.role, "DEVELOPER") && !!db,
    source: db ? (PROVIDERS[db.resource.provider] ?? db.resource.provider) : null,
    destinations: dests.filter((d) => d.driver).map((d) => d.label),
    run: run && {
      number: run.number,
      status: run.status,
      when: formatWhen(run.startedAt, new Date()),
      started: `${utc(run.startedAt)} UTC`,
      size: run.bytes ? formatBytes(run.bytes) : null,
      fingerprint: run.plaintextSha256 ? fingerprint(run.plaintextSha256) : null,
      what: describeRun(run, run.snapshots.filter((s) => s.status === "FAILED").map((s) => label(s.target))),
      uploads: run.snapshots.map((s) => ({ label: label(s.target), ok: s.status !== "FAILED" })),
      // Log lines are "HH:MM:SS text", already redacted when written.
      timeline: [
        ...run.log
          .split("\n")
          .filter(Boolean)
          .map((line) => ({ at: line.slice(0, 5), what: line.slice(9) })),
        ...acks.map((e) => ({ at: utc(e.createdAt), what: `Acknowledged by ${e.actor}` })),
      ],
      acknowledged: acks.length > 0,
    },
  };
}

/** Writes it down only: the alert stays until a backup succeeds. */
export async function backupAck(phone: Phone, slug: unknown) {
  const p = await project(phone, slug, "DEVELOPER");
  const run = await prisma.backupRun.findFirst({ where: { job: { projectId: p.id } }, orderBy: { startedAt: "desc" } });
  if (!run || run.status === "OK" || run.status === "RUNNING") throw new SecurityGateError("Nothing to acknowledge.", 409, "NOTHING_TO_ACK");
  const done = await prisma.projectEvent.findFirst({ where: { projectId: p.id, kind: "BACKUP", what: ack(run.number) } });
  if (!done) {
    await prisma.projectEvent.create({
      data: { projectId: p.id, actor: phone.user.name, via: `phone · ${phone.token.label}`, kind: "BACKUP", what: ack(run.number), environment: "production" },
    });
  }
  return { acknowledged: true };
}

/** A fresh backup of the project's databases, confirmed with Face ID. Runs on after the response (see the route). */
export async function backupRunNow(phone: Phone, slug: unknown, stepUp: unknown) {
  const p = await project(phone, slug, "DEVELOPER");
  requireDeviceSignature(phone.token, "backup.run", stepUp);
  const runs = await createBackupRuns(phone.workspace, { projectId: p.id });
  await prisma.projectEvent.create({
    data: { projectId: p.id, actor: phone.user.name, via: `phone · ${phone.token.label} · Face ID`, kind: "BACKUP", what: "Started a backup from a phone", environment: "production" },
  });
  return runs;
}

const MAX_MESSAGES = 20;
const MAX_CHARS = 4000;

/**
 * One Copilot reply, whole. Values are redacted before anything reaches the model, as on the web;
 * the model key comes from the person's vault, never from the phone.
 */
export async function assistantReply(phone: Phone, messages: unknown) {
  if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MESSAGES) {
    throw new SecurityGateError("Send the conversation.", 400, "BAD_REQUEST");
  }
  const ui: UIMessage[] = messages.map((m: { role?: unknown; text?: unknown }, i) => {
    if ((m.role !== "user" && m.role !== "assistant") || typeof m.text !== "string" || !m.text.trim() || m.text.length > MAX_CHARS) {
      throw new SecurityGateError("Each message needs a role and some text.", 400, "BAD_REQUEST");
    }
    return { id: String(i), role: m.role, parts: [{ type: "text", text: m.text }] };
  });

  const userId = phone.user.id;
  const key = await resolveAiKey(userId);
  if (!key) throw new SecurityGateError("No model key yet. Add one on the web in Settings › AI providers.", 400, "NO_MODEL_KEY");

  let streamed;
  try {
    streamed = await streamDevTowerCopilot(ui, { ...key, projects: await copilotProjects(userId), knownSecrets: await knownSecretsFor(userId) });
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Redaction check failed")) throw new SecurityGateError(err.message, 422, "REDACTION_FAILED");
    throw err;
  }
  const { result, report } = streamed;
  let text;
  try {
    text = await result.text;
  } catch (err) {
    if (err instanceof Error && err.name === "TimeoutError") throw new SecurityGateError(COPILOT_TIMED_OUT, 504, "TIMEOUT");
    throw err;
  }
  await prisma.aiRequest.create({ data: { userId, provider: key.provider, redacted: report.count } });
  return { text, provider: key.provider, redacted: report.count, keys: [...new Set(report.keys)] };
}
