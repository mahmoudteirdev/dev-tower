import Link from "next/link";
import { Alert, Steps } from "@/components/ui";
import { viewEmailRecovery } from "@/lib/recovery";
import { ConfirmRecovery } from "./ConfirmRecovery";
import { StartRecovery } from "./StartRecovery";
import { TimeLeft } from "./TimeLeft";

export const metadata = { title: "Recovery without codes · Dev Tower", referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";

const STEPS = [
  { name: "Ask", help: "You asked to recover the account." },
  { name: "Confirm from your email", help: "The link we sent proves the inbox is yours." },
  { name: "Wait 72 hours", help: "Signing in with Passkey and 2FA, or the cancel link, stops it." },
  { name: "Set up security again", help: "A new Passkey, 2FA app and recovery codes." },
];

/** Auth-RecoverEmail: ask, confirm from the email, wait 72 hours, set up again. */
export default async function RecoverEmailPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const view = t ? await viewEmailRecovery(t) : null;

  return (
    <div className="dt-panel ui-content" style={{ width: 520, maxWidth: "100%", padding: 32, gap: 16 }}>
      <span className="t-label c-muted">ACCOUNT RECOVERY · NO CODES</span>
      {!view && <StartRecovery />}

      {t && view?.state === "UNCONFIRMED" && (
        <>
          <h1 className="t-title">Start the 72-hour wait?</h1>
          <Steps label="Recovery steps" current={1} steps={STEPS} />
          <p className="t-sm c-muted" style={{ margin: 0 }}>
            After 72 hours every Passkey, 2FA app, session and token on the account is removed, and you set up security again.
          </p>
          <ConfirmRecovery token={t} />
        </>
      )}

      {view?.state === "WAITING" && (
        <>
          <h1 className="t-title">Recovery takes 72 hours</h1>
          <Steps label="Recovery steps" current={2} steps={STEPS} />
          <div className="ui-col" style={{ gap: 4 }}>
            <span className="t-label c-muted">TIME LEFT</span>
            <TimeLeft readyAt={view.readyAt.toISOString()} initial={view.readyAt.getTime() - new Date().getTime()} />
            <span className="t-sm c-muted">
              Ready on {view.readyAt.toISOString().slice(0, 16).replace("T", " ")} UTC. Keep this link: open it again then.
            </span>
          </div>
          <Alert tone="warn" title="Didn’t ask for this?" body="Use the cancel link in the same email, or sign in with your Passkey and 2FA code. Either one stops it." />
        </>
      )}

      {view?.state === "DONE" && (
        <>
          <h1 className="t-title">72 hours passed</h1>
          <Alert
            tone="ok"
            title="Your old access was removed"
            body="Every Passkey, 2FA app, session and token was revoked."
          />
          <p className="t-sm c-muted" style={{ margin: 0 }}>
            On the next page, open Create account and enter the same email. The code we send signs you back in to set up security again.
          </p>
          <Link className="dt-btn dt-btn-primary dt-btn-touch" href="/sign-in" style={{ width: "100%" }}>Start security setup</Link>
        </>
      )}

      {view?.state === "CANCELLED" && (
        <>
          <h1 className="t-title">This recovery was cancelled</h1>
          <p className="t-sm c-muted" style={{ margin: 0 }}>Nothing changed. Sign in normally, or start again.</p>
          <Link href="/recover/email" className="t-sm">Start again</Link>
        </>
      )}

      {view?.state === "UNKNOWN" && (
        <>
          <h1 className="t-title">This link isn’t valid</h1>
          <p className="t-sm c-muted" style={{ margin: 0 }}>It may have expired: links work for 24 hours, and a finished recovery for 7 days. Check that you copied all of it from the newest email.</p>
          <Link href="/recover/email" className="t-sm">Start again</Link>
        </>
      )}
      <Link href="/sign-in" className="t-sm">Back to sign in</Link>
    </div>
  );
}
