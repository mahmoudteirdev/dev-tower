import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { requireAccess } from "@/lib/access";

/** Every page in this group is behind the AAL2 gate and shares one shell. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user } = await requireAccess();
  return <AppShell account={{ name: user.name, email: user.email }}>{children}</AppShell>;
}
