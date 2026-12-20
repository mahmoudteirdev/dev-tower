import "server-only";

import { encryptSecret, redactEnvValue, sha256Hex } from "@dev-tower/core";
import type { LeakIncident, LeakKey, Project } from "@prisma/client";
import { z } from "zod";
import prisma from "./db";
import { checkLeaked } from "./leaks";
import { SecurityGateError } from "./security-gate";
import { fingerprint } from "./workspace";

/** One leak-response step for one key, shared by the web and the paired phone. Closing stays on the web. */

const ENVS = ["local", "preview", "production"];

export const KeyStep = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rotated"), key: z.string() }),
  z.object({ action: z.literal("skip"), key: z.string(), skip: z.boolean() }),
  z.object({
    action: z.literal("update"),
    key: z.string(),
    /** One new value per group of environments that shared a leaked value. */
    values: z.array(z.object({ envs: z.array(z.string()).min(1), value: z.string().trim().min(1).max(8192) })).min(1),
    stepUp: z.unknown().optional(),
  }),
  z.object({ action: z.literal("check"), key: z.string() }),
  z.object({ action: z.literal("confirm"), key: z.string() }),
]);
export type KeyStep = z.infer<typeof KeyStep>;

export function refuse(message: string, status = 409): never {
  throw new SecurityGateError(message, status, "LEAK_REFUSED");
}

type Incident = LeakIncident & { keys: LeakKey[]; project: Project };

/** The environments holding a key, grouped by shared value (each group gets one new value). */
export async function keyGroups(projectId: string, key: string) {
  const secrets = await prisma.encryptedSecret.findMany({
    where: { key, environment: { projectId, name: { in: ENVS } } },
    include: { environment: { select: { name: true } } },
  });
  const groups = new Map<string, string[]>();
  for (const s of secrets) groups.set(s.valueHash, [...(groups.get(s.valueHash) ?? []), s.environment.name]);
  return { secrets, groups: [...groups.values()] };
}

export async function runKeyStep(
  incident: Incident,
  body: KeyStep,
  /** `proveUpdate` runs the step-up for "update" and returns how it was proven, e.g. "web · Passkey". */
  who: { actor: string; via: string; proveUpdate: () => Promise<string> },
) {
  const { project } = incident;
  const event = (what: string, via = who.via, fp?: string, environment?: string) =>
    prisma.projectEvent.create({ data: { projectId: project.id, actor: who.actor, via, kind: "SECURITY", what, fingerprint: fp, environment } });

  const k = incident.keys.find((x) => x.key === body.key);
  if (!k) refuse("That key isn't part of this leak response.", 404);

  switch (body.action) {
    case "rotated": {
      if (k.state !== "TODO") refuse("Already marked as rotated.");
      await prisma.leakKey.update({ where: { id: k.id }, data: { state: "ROTATED" } });
      return { state: "ROTATED" };
    }
    case "skip": {
      if (body.skip ? k.state !== "TODO" : k.state !== "SKIPPED") refuse("Only a key you haven't started can be skipped.");
      await prisma.leakKey.update({ where: { id: k.id }, data: { state: body.skip ? "SKIPPED" : "TODO" } });
      await event(body.skip ? `Leak response: marked ${k.key} as not in Git history` : `Leak response: put ${k.key} back on the list`);
      return { state: body.skip ? "SKIPPED" : "TODO" };
    }
    case "update": {
      if (k.state !== "ROTATED" && k.state !== "UPDATED") refuse("Rotate the key at the provider first.");
      const { secrets } = await keyGroups(project.id, k.key);
      // Every environment holding the key gets exactly one new value. All checked
      // before step-up, so a mistake doesn't use up the proof.
      const given = body.values.flatMap((v) => v.envs);
      const envs = secrets.map((s) => s.environment.name);
      if (given.length !== new Set(given).size || envs.some((e) => !given.includes(e)) || given.some((e) => !envs.includes(e))) {
        refuse("Give one new value for each environment that holds this key.", 400);
      }
      if (body.values.some((v) => k.leakedHashes.includes(sha256Hex(v.value)))) {
        refuse("That's a leaked value. Paste the new key from the provider.", 400);
      }

      const via = await who.proveUpdate();
      const masterKey = process.env.VAULT_MASTER_KEY!;
      for (const v of body.values) {
        const valueHash = sha256Hex(v.value);
        const data = { encryptedVal: encryptSecret(v.value, masterKey), valueHash, redactedView: redactEnvValue(k.key, v.value) };
        for (const s of secrets.filter((s) => v.envs.includes(s.environment.name))) {
          await prisma.encryptedSecret.update({ where: { id: s.id }, data });
        }
        await event(`Leak response: replaced ${k.key} in ${v.envs.join(", ")}`, via, fingerprint(valueHash));
      }
      const check = await checkLeaked(k.leakedVals);
      const state = check.result === "dead" ? "DEAD" : "UPDATED";
      await prisma.leakKey.update({ where: { id: k.id }, data: { state, check: check.detail, checkedAt: new Date() } });
      if (state === "DEAD") await event(`Leak response: ${k.key}: ${check.detail}`);
      return { state, check: check.detail, result: check.result, envs };
    }
    case "check": {
      if (k.state !== "UPDATED") refuse("Update the key first.");
      const check = await checkLeaked(k.leakedVals);
      const state = check.result === "dead" ? "DEAD" : "UPDATED";
      await prisma.leakKey.update({ where: { id: k.id }, data: { state, check: check.detail, checkedAt: new Date() } });
      if (state === "DEAD") await event(`Leak response: ${k.key}: ${check.detail}`);
      return { state, check: check.detail, result: check.result };
    }
    case "confirm": {
      // Only for keys Dev Tower can't test; a key the provider still accepts can't be waved through.
      if (k.state !== "UPDATED") refuse("Update the key first.");
      const check = await checkLeaked(k.leakedVals);
      if (check.result === "alive") refuse(`${check.detail}. Revoke it at the provider, then check again.`);
      if (check.result === "dead") {
        await prisma.leakKey.update({ where: { id: k.id }, data: { state: "DEAD", check: check.detail, checkedAt: new Date() } });
        return { state: "DEAD", check: check.detail };
      }
      const detail = "revoked at the provider, confirmed by you";
      await prisma.leakKey.update({ where: { id: k.id }, data: { state: "DEAD", check: detail, checkedAt: new Date() } });
      await event(`Leak response: ${k.key}: ${detail}`);
      return { state: "DEAD", check: detail };
    }
  }
}
