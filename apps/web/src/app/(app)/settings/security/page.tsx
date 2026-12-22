import { PageHeader } from "@/components/PageHeader";
import { plural } from "@/components/project-issues";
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
      ? `used ${formatWhen(p.lastUsedAt, now)}`
      : `added ${p.createdAt ? formatWhen(p.createdAt, now) : "during setup"}, not used since`,
  }));

  // Labels are stored as "DESKTOP · Windows".
  const plain = (label: string, sep: string) => label.replaceAll(" · ", sep);
  const seen = (d: Date | null) => (d ? `last used ${formatWhen(d, now)}` : "not used yet");
  const devices: DeviceRow[] = [
    ...tokens
      .filter((t) => t.kind === "MOBILE")
      .map((t) => ({ id: t.id, type: "token" as const, name: plain(t.label, ", "), kind: "Paired phone", seen: seen(t.lastUsedAt) })),
    ...tokens
      .filter((t) => t.kind === "CLI")
      .map((t) => ({ id: t.id, type: "token" as const, name: plain(t.label, ", "), kind: "dt CLI", seen: seen(t.lastUsedAt) })),
    ...sessions
      .sort((a, b) => Number(b.id === sessionId) - Number(a.id === sessionId))
      .map((s) => ({
        id: s.id,
        type: (s.id === sessionId ? "this" : "session") as DeviceRow["type"],
        name: plain(browserLabel(s.userAgent), " on "),
        kind: "Browser",
        seen: s.id === sessionId ? "this session" : `last used ${formatWhen(s.updatedAt, now)}`,
      })),
  ];

  return (
    <>
      <SettingsTabs active="security" />
      <PageHeader
        title={`Protected by ${plural(passkeys.length, "Passkey")} and 2FA`}
        subtitle="Your last Passkey can’t be removed, and 2FA can be replaced but not turned off."
      />
      <SecurityView passkeys={passkeyRows} codesLeft={codesLeft} devices={devices} pairSeconds={PAIR_SECONDS} />
    </>
  );
}
