import Link from "next/link";
import { requireAccess } from "@/lib/access";
import prisma from "@/lib/db";
import { formatWhen } from "@/lib/workspace";
import { RecoveryKitFlow } from "./RecoveryKitFlow";

export default async function RecoveryKitPage() {
  const { user } = await requireAccess();
  const kit = await prisma.recoveryKit.findUnique({ where: { userId: user.id } });
  const now = new Date();
  return (
    <>
      <Link href="/backups" className="t-sm">
        ← Backups
      </Link>
      <RecoveryKitFlow
        email={user.email}
        kit={
          kit && {
            kitId: kit.kitId,
            createdAt: formatWhen(kit.createdAt, now),
            confirmedAt: kit.confirmedAt && formatWhen(kit.confirmedAt, now),
          }
        }
      />
    </>
  );
}
