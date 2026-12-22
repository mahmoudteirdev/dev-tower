import Link from "next/link";
import { CancelRecovery } from "./CancelRecovery";

export const metadata = { title: "Cancel recovery · Dev Tower", referrer: "no-referrer" as const };

/** The cancel link from the recovery email. */
export default async function CancelRecoveryPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  return (
    <div className="ui-narrow">
      <CancelRecovery token={t ?? ""} />
      <Link href="/sign-in" className="t-sm">Back to sign in</Link>
    </div>
  );
}
