import type { ReactNode } from "react";
import { AppShell } from "@/components/AppShell";
import { requireAccess } from "@/lib/access";
import prisma from "@/lib/db";

/** Every page in this group is behind the AAL2 gate and shares one shell. */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const { user } = await requireAccess();
  const projects = await prisma.project.findMany({
    where: { userId: user.id, archivedAt: null },
    select: { name: true, slug: true },
    orderBy: { name: "asc" },
  });
  return (
    <AppShell account={{ name: user.name, email: user.email }} projects={projects}>
      {children}
    </AppShell>
  );
}
