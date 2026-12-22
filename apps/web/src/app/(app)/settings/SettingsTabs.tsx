import { RouteTabs } from "@/components/ui";

/** The sections of Settings, in the design's order. */
const ITEMS = [
  { id: "security", label: "Security", href: "/settings/security" },
  { id: "storage", label: "Storage", href: "/settings/storage" },
  { id: "ai", label: "AI providers", href: "/settings/ai" },
  { id: "team", label: "Team", href: "/settings/team" },
  { id: "billing", label: "Billing", href: "/settings/billing" },
  { id: "account", label: "Account", href: "/settings/account" },
];

export function SettingsTabs({ active }: { active: "storage" | "ai" | "team" | "billing" | "account" | "security" }) {
  return <RouteTabs label="Settings sections" items={ITEMS} active={active} />;
}
