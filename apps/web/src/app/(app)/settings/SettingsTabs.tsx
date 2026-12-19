import { RouteTabs } from "@/components/ui";

/** Settings sections that exist so far; Storage comes with a later step. */
const ITEMS = [
  { id: "ai", label: "AI providers", href: "/settings/ai" },
  { id: "team", label: "Team", href: "/settings/team" },
  { id: "billing", label: "Billing", href: "/settings/billing" },
  { id: "account", label: "Account", href: "/settings/account" },
  { id: "security", label: "Security", href: "/settings/security" },
];

export function SettingsTabs({ active }: { active: "ai" | "team" | "billing" | "account" | "security" }) {
  return <RouteTabs label="Settings sections" items={ITEMS} active={active} />;
}
