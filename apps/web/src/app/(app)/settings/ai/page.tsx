import { redactTextForAI } from "@dev-tower/core";
import { PageHeader } from "@/components/PageHeader";
import { requireAccess } from "@/lib/access";
import { loadAiProviders } from "@/lib/ai-keys";
import prisma from "@/lib/db";
import { SettingsTabs } from "../SettingsTabs";
import { AiProvidersView } from "./AiProvidersView";

export const metadata = { title: "AI providers · Dev Tower" };

/** Made-up values only: this shows the redactor's patterns, not anything from the vault. */
const SAMPLE =
  "Why does postgres://app:Pa55-example-only@ep-calm-sea-12.neon.tech/shop time out? " +
  "Stripe key is sk_live_EXAMPLEexample1234 and the deploy token ghp_EXAMPLEexample0000aaaa.";

export default async function AiProvidersPage() {
  const { user } = await requireAccess();
  const now = new Date();
  const since = new Date(now.getTime() - 30 * 24 * 3600_000);
  const [providers, stats] = await Promise.all([
    loadAiProviders(user.id),
    prisma.aiRequest.aggregate({ where: { userId: user.id, createdAt: { gte: since } }, _count: true, _sum: { redacted: true } }),
  ]);
  const inUse = providers.find((p) => p.isDefault);
  return (
    <>
      <SettingsTabs active="ai" />
      <PageHeader title={inUse ? `Copilot uses ${inUse.name}` : "Copilot needs a model key"} subtitle="Keys are encrypted in your vault and never shown again." />
      <AiProvidersView
        providers={providers}
        requests={stats._count}
        redacted={stats._sum.redacted ?? 0}
        sample={{ original: SAMPLE, redacted: redactTextForAI(SAMPLE) }}
      />
    </>
  );
}
