import "server-only";

import { syncAlerts, type Alert } from "./alerts";
import prisma from "./db";

/**
 * Push for paired phones, through the Expo Push API. Pushes never carry key
 * names or values; project names only when the phone turned that on.
 */

export interface PushPrefs {
  /** Failed backups (leaks and shared hosts always push). */
  backups: boolean;
  /** Show project names on the lock screen. Off: "Dev Tower · Something needs your attention." */
  projectNames: boolean;
}

export function readPrefs(json: unknown): PushPrefs {
  const p = (json && typeof json === "object" ? json : {}) as Partial<PushPrefs>;
  return { backups: p.backups !== false, projectNames: p.projectNames === true };
}

/** An Expo token; anything else (Expo web, tests) is logged and not sent. */
const EXPO_TOKEN = /^Expo(nent)?PushToken\[.+\]$/;
const SEND_URL = "https://exp.host/--/api/v2/push/send";

function pushable(a: Alert, prefs: PushPrefs) {
  if (a.category === "SECURITY") return true;
  return a.category === "BACKUP" && a.severity === "critical" && prefs.backups;
}

function message(a: Alert, names: boolean) {
  if (a.kind === "Leak") {
    return names ? { title: `Leak · ${a.subject}`, body: "Open Dev Tower to see what leaked." } : { title: "Dev Tower", body: "Something needs your attention." };
  }
  if (a.kind === "Shared host") {
    return names ? { title: `Shared host · ${a.subject}`, body: "Two projects use the same database host." } : { title: "Dev Tower", body: "Something needs your attention." };
  }
  return names ? { title: `Backup failed · ${a.subject}`, body: "The last backup didn't finish." } : { title: "Dev Tower", body: "A backup needs attention." };
}

/**
 * After a scan or a backup run: works out each member's alerts and pushes the
 * ones that just opened to their paired phones. Three or more become one push.
 */
export async function pushNewAlerts(workspaceId: string) {
  const members = await prisma.workspaceMember.findMany({ where: { workspaceId }, select: { userId: true } });
  const phones = await prisma.deviceToken.findMany({
    where: {
      userId: { in: members.map((m) => m.userId) },
      kind: "MOBILE",
      revokedAt: null,
      pushToken: { not: null },
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: { id: true, userId: true, label: true, pushToken: true, pushPrefs: true },
  });
  for (const userId of new Set(phones.map((p) => p.userId))) {
    const { fresh } = await syncAlerts(userId, workspaceId);
    for (const phone of phones.filter((p) => p.userId === userId)) {
      const prefs = readPrefs(phone.pushPrefs);
      const due = fresh.filter((a) => pushable(a, prefs));
      if (!due.length) continue;
      const msgs =
        due.length > 2
          ? [{ title: "Dev Tower", body: `${due.length} things need your attention.` }]
          : due.map((a) => message(a, prefs.projectNames));
      await send(phone, msgs);
    }
  }
}

/** An account-security notice to every paired phone, whatever its alert settings. */
export async function pushSecurityNotice(userId: string, body: string) {
  const phones = await prisma.deviceToken.findMany({
    where: { userId, kind: "MOBILE", revokedAt: null, pushToken: { not: null }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    select: { id: true, label: true, pushToken: true },
  });
  for (const phone of phones) await send(phone, [{ title: "Dev Tower · Security", body }]);
}

async function send(phone: { id: string; label: string; pushToken: string | null }, msgs: { title: string; body: string }[]) {
  for (const m of msgs) console.info(`[dev-tower] Push to ${phone.label}: ${m.title} · ${m.body}${EXPO_TOKEN.test(phone.pushToken!) ? "" : " (not sent: no Expo token)"}`);
  if (!EXPO_TOKEN.test(phone.pushToken!)) return;
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json" };
  if (process.env.EXPO_ACCESS_TOKEN) headers.authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
  const res = await fetch(SEND_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(msgs.map((m) => ({ to: phone.pushToken, title: m.title, body: m.body, sound: "default", data: { open: "pulse" } }))),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  const tickets = ((await res?.json().catch(() => null)) as { data?: { status: string; details?: { error?: string } }[] } | null)?.data ?? [];
  // The phone uninstalled the app or turned notifications off: stop pushing to it.
  if (tickets.some((t) => t.details?.error === "DeviceNotRegistered")) {
    await prisma.deviceToken.update({ where: { id: phone.id }, data: { pushToken: null } });
  }
}
