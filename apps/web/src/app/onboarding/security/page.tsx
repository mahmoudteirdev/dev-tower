import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { Badge } from "@/components/ui";
import { getAccess } from "@/lib/access";
import { shouldReplaceTotp } from "@/lib/recovery";
import { GateClient } from "./GateClient";

export const metadata = { title: "Secure your account · Dev Tower" };

/** Web-Gate: Passkey → TOTP → recovery codes, with the sidebar locked until AAL2. */
export default async function SecurityGatePage() {
  const access = await getAccess();
  if (!access) redirect("/sign-in");
  const { gate, user } = access;
  // Enrolled but this session hasn't passed TOTP: that happens on sign-in.
  if (gate.code === "STEP_UP_REQUIRED") redirect("/sign-in");

  const step = !gate.hasPasskey ? 0 : !gate.has2FA ? 1 : gate.allowed ? 3 : 2;
  return (
    <AppShell
      account={{ name: user.name, email: user.email }}
      locked={!gate.allowed}
      status={<Badge>{gate.allowed ? "AAL2" : "AAL1 · Not enrolled"}</Badge>}
    >
      <GateClient step={step} email={user.email} replaceTotp={step === 3 && (await shouldReplaceTotp(user.id))} />
    </AppShell>
  );
}
