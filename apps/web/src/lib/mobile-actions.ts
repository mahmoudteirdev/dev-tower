import "server-only";

import { decryptSecret } from "@dev-tower/core";
import prisma from "./db";
import { requireDeviceStepUp } from "./device-proof";
import { keyGroups, refuse, runKeyStep, type KeyStep } from "./leak-steps";
import { consoleFor, openIncident } from "./leaks";
import { atLeast } from "./members";
import type { requireMobile } from "./mobile";
import { SecurityGateError } from "./security-gate";
import { formatWhen } from "./workspace";

/** What the paired phone changes or reveals: the vault and leak response. Each step-up is Face ID (device key) + 2FA. */

type Phone = Awaited<ReturnType<typeof requireMobile>>;

const ENVS = ["production", "preview", "local"] as const;
const UNLOCK_MS = 5 * 60_000;
export const CLIPBOARD_SECONDS = 30;

async function phoneProject({ workspace }: Phone, slug: unknown) {
  // Client viewers never see key names or values, on the web or here.
  if (!atLeast(workspace.role, "DEVELOPER")) throw new SecurityGateError("Viewers can't open the vault.", 403, "FORBIDDEN");
  if (typeof slug !== "string") throw new SecurityGateError("Pick a project.", 400, "BAD_REQUEST");
  const project = await prisma.project.findFirst({ where: { slug, workspaceId: workspace.id, archivedAt: null } });
  if (!project) throw new SecurityGateError("Project not found.", 404, "NOT_FOUND");
  return project;
}

const event = (projectId: string, phone: Phone, what: string, environment?: string) =>
  prisma.projectEvent.create({
    data: { projectId, actor: phone.user.name, via: `phone · ${phone.token.label}`, kind: "SECURITY", what, environment },
  });

/** Key names per environment for every project (never values), and which vault this phone has open. */
export async function vaultList(phone: Phone) {
  if (!atLeast(phone.workspace.role, "DEVELOPER")) throw new SecurityGateError("Viewers can't open the vault.", 403, "FORBIDDEN");
  const projects = await prisma.project.findMany({
    where: { workspaceId: phone.workspace.id, archivedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, slug: true, name: true, environments: { select: { name: true, secrets: { select: { key: true }, orderBy: { key: "asc" } } } } },
  });
  const t = phone.token;
  const open = t.vaultUntil && t.vaultUntil > new Date() ? projects.find((p) => p.id === t.vaultProjectId) : undefined;
  return {
    projects: projects.map((p) => ({
      slug: p.slug,
      name: p.name,
      envs: Object.fromEntries(ENVS.map((e) => [e, p.environments.find((x) => x.name === e)?.secrets.map((s) => s.key) ?? []])),
    })),
    unlocked: open ? { project: open.slug, until: t.vaultUntil!.toISOString() } : null,
    clipboardSeconds: CLIPBOARD_SECONDS,
  };
}

/** Face ID + 2FA opens one project's vault on this phone for 5 minutes. */
export async function vaultUnlock(phone: Phone, slug: unknown, stepUp: unknown) {
  const project = await phoneProject(phone, slug);
  await requireDeviceStepUp(phone.token, "vault.unlock", stepUp);
  const until = new Date(Date.now() + UNLOCK_MS);
  await prisma.deviceToken.update({ where: { id: phone.token.id }, data: { vaultProjectId: project.id, vaultUntil: until } });
  await event(project.id, phone, "Unlocked the vault on a phone (5 min)");
  return { project: project.slug, until: until.toISOString() };
}

export async function vaultLock(phone: Phone) {
  await prisma.deviceToken.update({ where: { id: phone.token.id }, data: { vaultProjectId: null, vaultUntil: null } });
  return { locked: true };
}

/** One value for the clipboard while the vault is open. The phone never shows it. */
export async function vaultCopy(phone: Phone, slug: unknown, env: unknown, key: unknown) {
  const project = await phoneProject(phone, slug);
  const t = phone.token;
  if (t.vaultProjectId !== project.id || !t.vaultUntil || t.vaultUntil < new Date()) {
    throw new SecurityGateError("The vault is locked. Unlock it with Face ID and your 2FA code.", 403, "VAULT_LOCKED");
  }
  if (typeof env !== "string" || typeof key !== "string") throw new SecurityGateError("Pick a key.", 400, "BAD_REQUEST");
  const secret = await prisma.encryptedSecret.findFirst({ where: { key, environment: { projectId: project.id, name: env } } });
  if (!secret) throw new SecurityGateError("Secret not found.", 404, "NOT_FOUND");
  const value = decryptSecret(secret.encryptedVal, process.env.VAULT_MASTER_KEY!);
  await event(project.id, phone, `Copied ${key} on a phone (clipboard clears in ${CLIPBOARD_SECONDS} s)`, env);
  return { value, clearAfterSeconds: CLIPBOARD_SECONDS };
}

/** The open leak response, as the web's leak response page shows it (it opens one when .env is flagged). */
export async function leakView(phone: Phone, slug: unknown) {
  const project = await phoneProject(phone, slug);
  const latest = await prisma.leakIncident.findFirst({ where: { projectId: project.id }, orderBy: { openedAt: "desc" } });
  if ((!latest || latest.status !== "OPEN") && project.envIgnoredInGit) return { project: { slug: project.slug, name: project.name }, incident: null };
  const incident = await openIncident(project.id);
  const keys = [];
  for (const k of incident.keys.sort((a, b) => a.key.localeCompare(b.key))) {
    const { secrets, groups } = await keyGroups(project.id, k.key);
    keys.push({
      key: k.key,
      state: k.state,
      console: consoleFor(k.key, secrets[0]?.redactedView ?? ""),
      envs: secrets.map((s) => s.environment.name),
      // Different leaked values per environment need one new value each: that's done on the web.
      sameEverywhere: groups.length <= 1,
      check: k.check,
    });
  }
  return {
    project: { slug: project.slug, name: project.name },
    incident: { opened: formatWhen(incident.openedAt, new Date()), keys },
  };
}

/** A key step from the phone. "update" takes one value for every environment, confirmed with Face ID + 2FA. */
export async function leakStep(phone: Phone, slug: unknown, body: { action: string; key: string; value?: string; stepUp?: unknown }) {
  const project = await phoneProject(phone, slug);
  const incident = await prisma.leakIncident.findFirst({ where: { status: "OPEN", projectId: project.id }, include: { keys: true, project: true } });
  if (!incident) refuse("No open leak response for this project.", 404);

  let step: KeyStep;
  if (body.action === "update") {
    const value = body.value?.trim();
    if (!value || value.length > 8192) refuse("Paste the new value from the provider.", 400);
    const { groups } = await keyGroups(project.id, body.key);
    if (!groups.length) refuse("That key isn't in the vault anymore.", 404);
    if (groups.length > 1) refuse("This key had different values per environment. Update it on the web, one value each.", 400);
    step = { action: "update", key: body.key, values: [{ envs: groups[0]!, value }] };
  } else if (body.action === "rotated" || body.action === "check" || body.action === "confirm") {
    step = { action: body.action, key: body.key };
  } else {
    refuse("That step isn't available on the phone.", 400);
  }

  return runKeyStep(incident, step, {
    actor: phone.user.name,
    via: `phone · ${phone.token.label}`,
    proveUpdate: async () => {
      await requireDeviceStepUp(phone.token, "leak.update", body.stepUp);
      return `phone · ${phone.token.label} · Face ID + code`;
    },
  });
}
