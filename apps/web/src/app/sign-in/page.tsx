import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { safeNext } from "@/lib/safe-next";
import { SignInClient } from "./SignInClient";

export const metadata = { title: "Sign in · Dev Tower" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const access = await getAccess();
  if (access?.gate.allowed) redirect(safeNext((await searchParams).next));
  if (access?.gate.code === "SECURITY_ENROLLMENT_REQUIRED") redirect("/onboarding/security");

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header className="ui-row" style={{ padding: "20px 24px" }}>
        <span className="ui-row" style={{ fontWeight: 600, fontSize: 15 }}>
          <span className="ui-brand-mark" aria-hidden />
          Dev Tower
        </span>
      </header>
      <main
        id="main"
        className="ui-main"
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "row",
          alignItems: "flex-start",
          justifyContent: "center",
          padding: "6vh 16px 48px",
        }}
      >
        <SignInClient
          // Passkey done, TOTP still due: the session exists but is below AAL2.
          needTotp={access?.gate.code === "STEP_UP_REQUIRED"}
          email={access?.user.email}
        />
      </main>
      <footer className="ui-row t-sm c-muted" style={{ padding: "16px 24px", justifyContent: "center" }}>
        Passkey + 2FA required on every account
      </footer>
    </div>
  );
}
