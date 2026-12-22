import { CaretUpDown } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

export interface WorkspaceSwitcherProps {
  workspace: string;
  plan: string;
  /** How many workspaces the account has. */
  count: number;
  href?: string;
}

/** Sits under the brand on every web screen; opens Team settings. */
export function WorkspaceSwitcher({ workspace, plan, count, href = "/settings/team" }: WorkspaceSwitcherProps) {
  return (
    <Link href={href} className="ui-nav ui-switcher" aria-label={`Workspace: ${workspace}. Switch workspace`}>
      <span className="ui-switcher-text">
        <span className="ui-switcher-name">{workspace}</span>
        <span className="ui-switcher-meta">
          {plan}
          {count > 1 && `, ${count} workspaces`}
        </span>
      </span>
      <CaretUpDown className="dt-icon" aria-hidden />
    </Link>
  );
}
