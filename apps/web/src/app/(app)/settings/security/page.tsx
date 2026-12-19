import { PageHeader } from "@/components/PageHeader";
import { requireAccess } from "@/lib/access";
import prisma from "@/lib/db";
import { browserLabel, PAIR_SECONDS } from "@/lib/devices";
import { recoveryCodesLeft } from "@/lib/security-settings";
import { formatWhen } from "@/lib/workspace";
import { SettingsTabs } from "../SettingsTabs";
import { SecurityView, type DeviceRow, type PasskeyRow } from "./SecurityView";

export const metadata = { title: "Security · Dev Tower" };

export default async function SecurityPage() {
  const { user, sessionId } = await requireAccess();
  const now = new Date();
  const [passkeys, codesLeft, sessions, tokens] = await Promise.all([
    prisma.passkey.findMany({
      where: { userId: user.id },
      select: { id: true, name: true, createdAt: true, lastUsedAt: true },
      orderBy: { createdAt: "asc" },
    }),
    recoveryCodesLeft(user.id),
    prisma.session.findMany({
      where: { userId: user.id, expiresAt: { gt: now } },
      select: { id: true, userAgent: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.deviceToken.findMany({
      where: { userId: user.id, kind: { in: ["MOBILE", "CLI"] }, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      select: { id: true, kind: true, label: true, lastUsedAt: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const passkeyRows: PasskeyRow[] = passkeys.map((p, i) => ({
    id: p.id,
    name: p.name || `Passkey ${i + 1}`,
    used: p.lastUsedAt
      ? `Used ${formatWhen(p.lastUsedAt, now)}`
      : `Added ${p.createdAt ? formatWhen(p.createdAt, now) : "during setup"} · not used since`,
  }));

  const seen = (d: Date | null) => (d ? formatWhen(d, now) : "not used yet");
  const devices: DeviceRow[] = [
    ...tokens
      .filter((t) => t.kind === "MOBILE")
      .map((t) => ({ id: t.id, type: "token" as const, name: t.label, kind: "Mobile · paired", seen: seen(t.lastUsedAt) })),
    ...tokens
      .filter((t) => t.kind === "CLI")
      .map((t) => ({ id: t.id, type: "token" as const, name: `dt CLI · ${t.label}`, kind: "CLI session", seen: seen(t.lastUsedAt) })),
    ...sessions
      .sort((a, b) => Number(b.id === sessionId) - Number(a.id === sessionId))
      .map((s) => ({
        id: s.id,
        type: (s.id === sessionId ? "this" : "session") as DeviceRow["type"],
        name: browserLabel(s.userAgent),
        kind: s.id === sessionId ? "This session" : "Browser session",
        seen: s.id === sessionId ? "now" : formatWhen(s.updatedAt, now),
      })),
  ];

  return (
    <>
      <PageHeader title="Settings" subtitle="Passkeys, 2FA, recovery codes and devices." />
      <SettingsTabs active="security" />
      <SecurityView passkeys={passkeyRows} codesLeft={codesLeft} devices={devices} pairSeconds={PAIR_SECONDS} />
    </>
  );
}
