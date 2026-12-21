import Link from "next/link";
import { cancelEmailRecovery } from "@/lib/recovery";

export const metadata = { title: "Cancel recovery · Dev Tower", referrer: "no-referrer" as const };
export const dynamic = "force-dynamic";

/** The cancel link from the recovery email. Opening it is enough: stopping a recovery is always safe. */
export default async function CancelRecoveryPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const cancelled = await cancelEmailRecovery(t);
  return (
    <div className="dt-panel ui-content" style={{ width: 440, maxWidth: "100%", padding: 32, gap: 16 }}>
      <h1 className="t-title">{cancelled ? "Recovery cancelled" : "Nothing to cancel"}</h1>
      <p className="t-sm c-muted" style={{ margin: 0 }}>
        {cancelled
          ? "Nothing changed on your account. Anyone who knows your email can ask for a recovery, so a request alone doesn’t mean someone got in."
          : "This link isn’t valid, or the recovery already finished."}
      </p>
      <Link href="/sign-in" className="t-sm">Back to sign in</Link>
    </div>
  );
}
