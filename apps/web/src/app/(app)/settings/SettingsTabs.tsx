import { RouteTabs } from "@/components/ui";

/** Settings sections that exist so far; Security, Storage and AI providers come with later steps. */
const ITEMS = [
  { id: "team", label: "Team", href: "/settings/team" },
  { id: "billing", label: "Billing", href: "/settings/billing" },
  { id: "account", label: "Account", href: "/settings/account" },
];

export function SettingsTabs({ active }: { active: "team" | "billing" | "account" }) {
  return <RouteTabs label="Settings sections" items={ITEMS} active={active} />;
}
