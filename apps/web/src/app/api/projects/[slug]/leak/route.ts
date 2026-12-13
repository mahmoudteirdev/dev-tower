import { encryptSecret, redactEnvValue, sha256Hex } from "@dev-tower/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { currentWorkspace, requireProject } from "@/lib/members";
import { checkLeaked } from "@/lib/leaks";
import { requireEnforcedSecurity, SecurityGateError, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";
import { fingerprint } from "@/lib/workspace";

const ENVS = ["local", "preview", "production"];

const Body = z.discriminatedUnion("action", [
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
  z.object({ action: z.literal("close"), ignored: z.literal(true) }),
]);

function refuse(message: string, status = 409): never {
  throw new SecurityGateError(message, status, "LEAK_REFUSED");
}

/** One step of a leak response for one key, or closing the incident. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const { slug } = await params;
    const body = Body.parse(await request.json());
    const { user } = await requireEnforcedSecurity(request.headers);
    // Not refused on a read-only project: stopping a leak always has to work.
    const ws = await currentWorkspace(user.id);
    const { project: found } = await requireProject(user.id, { slug, workspaceId: ws.id, archivedAt: null }, "DEVELOPER");
    const incident = await prisma.leakIncident.findFirst({
      where: { status: "OPEN", projectId: found.id },
      include: { keys: true, project: true },
    });
    if (!incident) refuse("No open leak response for this project.", 404);
    const { project } = incident;
    const event = (what: string, via = "web", fp?: string, environment?: string) =>
      prisma.projectEvent.create({ data: { projectId: project.id, actor: user.name, via, kind: "SECURITY", what, fingerprint: fp, environment } });

    if (body.action === "close") {
      const open = incident.keys.filter((k) => k.state !== "DEAD" && k.state !== "SKIPPED");
      if (open.length) refuse(`${open.length} ${open.length === 1 ? "key is" : "keys are"} not verified dead yet.`);
      await prisma.$transaction([
        // The leaked copies were kept only for testing; nothing needs them now.
        prisma.leakKey.updateMany({ where: { incidentId: incident.id }, data: { leakedVals: [] } }),
        prisma.leakIncident.update({ where: { id: incident.id }, data: { status: "RESOLVED", resolvedAt: new Date() } }),
        // The user confirmed .gitignore covers .env files; the next scan re-checks it.
        // Raw SQL so updatedAt, shown as the last scan time, stays put.
        prisma.$executeRaw`update dt_project set "envIgnoredInGit" = true where id = ${project.id}`,
      ]);
      const dead = incident.keys.filter((k) => k.state === "DEAD").length;
      await event(`Closed leak response: ${dead} ${dead === 1 ? "key" : "keys"} rotated and verified dead`);
      return NextResponse.json({ ok: true });
    }

    const k = incident.keys.find((x) => x.key === body.key);
    if (!k) refuse("That key isn't part of this leak response.", 404);

    switch (body.action) {
      case "rotated": {
        if (k.state !== "TODO") refuse("Already marked as rotated.");
        await prisma.leakKey.update({ where: { id: k.id }, data: { state: "ROTATED" } });
        return NextResponse.json({ state: "ROTATED" });
      }
      case "skip": {
        if (body.skip ? k.state !== "TODO" : k.state !== "SKIPPED") refuse("Only a key you haven't started can be skipped.");
        await prisma.leakKey.update({ where: { id: k.id }, data: { state: body.skip ? "SKIPPED" : "TODO" } });
        await event(body.skip ? `Leak response: marked ${k.key} as not in Git history` : `Leak response: put ${k.key} back on the list`);
        return NextResponse.json({ state: body.skip ? "SKIPPED" : "TODO" });
      }
      case "update": {
        if (k.state !== "ROTATED" && k.state !== "UPDATED") refuse("Rotate the key at the provider first.");
        const secrets = await prisma.encryptedSecret.findMany({
          where: { key: k.key, environment: { projectId: project.id, name: { in: ENVS } } },
          include: { environment: { select: { name: true } } },
        });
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

        const { method } = await requireStepUp(request.headers, "leak.update", body.stepUp);
        const masterKey = process.env.VAULT_MASTER_KEY!;
        const via = `web · ${method === "passkey" ? "Passkey" : "code"}`;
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
        return NextResponse.json({ state, check: check.detail, result: check.result, envs });
      }
      case "check": {
        if (k.state !== "UPDATED") refuse("Update the key first.");
        const check = await checkLeaked(k.leakedVals);
        const state = check.result === "dead" ? "DEAD" : "UPDATED";
        await prisma.leakKey.update({ where: { id: k.id }, data: { state, check: check.detail, checkedAt: new Date() } });
        if (state === "DEAD") await event(`Leak response: ${k.key}: ${check.detail}`);
        return NextResponse.json({ state, check: check.detail, result: check.result });
      }
      case "confirm": {
        // Only for keys Dev Tower can't test; a key the provider still accepts can't be waved through.
        if (k.state !== "UPDATED") refuse("Update the key first.");
        const check = await checkLeaked(k.leakedVals);
        if (check.result === "alive") refuse(`${check.detail}. Revoke it at the provider, then check again.`);
        if (check.result === "dead") {
          await prisma.leakKey.update({ where: { id: k.id }, data: { state: "DEAD", check: check.detail, checkedAt: new Date() } });
          return NextResponse.json({ state: "DEAD", check: check.detail });
        }
        const detail = "revoked at the provider, confirmed by you";
        await prisma.leakKey.update({ where: { id: k.id }, data: { state: "DEAD", check: detail, checkedAt: new Date() } });
        await event(`Leak response: ${k.key}: ${detail}`);
        return NextResponse.json({ state: "DEAD", check: detail });
      }
    }
  } catch (err) {
    return securityErrorResponse(err);
  }
}
