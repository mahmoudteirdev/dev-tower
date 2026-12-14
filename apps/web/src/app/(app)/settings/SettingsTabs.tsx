import { RouteTabs } from "@/components/ui";

/** Settings sections that exist so far; Security and Storage come with later steps. */
const ITEMS = [
  { id: "ai", label: "AI providers", href: "/settings/ai" },
  { id: "team", label: "Team", href: "/settings/team" },
  { id: "billing", label: "Billing", href: "/settings/billing" },
  { id: "account", label: "Account", href: "/settings/account" },
];

export function SettingsTabs({ active }: { active: "ai" | "team" | "billing" | "account" }) {
  return <RouteTabs label="Settings sections" items={ITEMS} active={active} />;
}
