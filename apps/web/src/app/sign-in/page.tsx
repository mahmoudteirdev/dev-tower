import { redirect } from "next/navigation";
import { PlainFrame } from "@/components/StatusPage";
import { getAccess } from "@/lib/access";
import { emailMode } from "@/lib/email";
import { safeNext } from "@/lib/safe-next";
import { SignInClient } from "./SignInClient";

export const metadata = { title: "Sign in · Dev Tower" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const access = await getAccess();
  if (access?.gate.allowed) redirect(safeNext((await searchParams).next));
  if (access?.gate.code === "SECURITY_ENROLLMENT_REQUIRED") redirect("/onboarding/security");

  return (
    <PlainFrame>
      <SignInClient
        // Passkey done, TOTP still due: the session exists but is below AAL2.
        needTotp={access?.gate.code === "STEP_UP_REQUIRED"}
        email={access?.user.email}
        emailLogged={emailMode() === "log"}
      />
    </PlainFrame>
  );
}
