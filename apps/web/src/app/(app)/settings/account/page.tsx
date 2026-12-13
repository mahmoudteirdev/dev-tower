import { PageHeader } from "@/components/PageHeader";
import { deletePhrase } from "@/lib/account";
import { requireAccess } from "@/lib/access";
import prisma from "@/lib/db";
import { SettingsTabs } from "../SettingsTabs";
import { AccountView } from "./AccountView";

export const metadata = { title: "Account · Dev Tower" };

export default async function AccountPage() {
  const { user } = await requireAccess();
  const [me, kit, clientWorkspaces] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { name: true, email: true, deleteAt: true } }),
    prisma.recoveryKit.findUnique({ where: { userId: user.id }, select: { kitId: true } }),
    prisma.workspace.count({ where: { ownerId: user.id, kind: "CLIENT" } }),
  ]);
  return (
    <>
      <PageHeader title="Settings" subtitle="Your account, your data, and how to leave with all of it." />
      <SettingsTabs active="account" />
      <AccountView
        name={me.name}
        email={me.email}
        hasKit={!!kit}
        phrase={deletePhrase(me.name)}
        clientWorkspaces={clientWorkspaces}
        deleteAt={me.deleteAt ? me.deleteAt.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : null}
      />
    </>
  );
}
