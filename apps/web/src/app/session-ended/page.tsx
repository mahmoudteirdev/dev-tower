import Link from "next/link";
import { redirect } from "next/navigation";
import { PlainFrame, StatusCard } from "@/components/StatusPage";
import { getAccess } from "@/lib/access";
import { safeNext } from "@/lib/safe-next";

export const metadata = { title: "Your session ended · Dev Tower" };

/** 401 for someone who was signed in. Signing in again leads back to the page they opened. */
export default async function SessionEndedPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await getAccess()) redirect(next);
  return (
    <PlainFrame>
      <StatusCard
        code="401"
        title="Your session ended"
        body="For security, sessions end after 7 days without use, or when one is signed out from another device. Sign in and you’ll be back on the page you opened."
        actions={
          <Link className="dt-btn dt-btn-primary" href={next === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(next)}`}>
            Sign in again
          </Link>
        }
      />
    </PlainFrame>
  );
}
