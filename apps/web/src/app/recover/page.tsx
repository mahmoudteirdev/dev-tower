import { redirect } from "next/navigation";
import { getAccess } from "@/lib/access";
import { RecoverClient } from "./RecoverClient";

export const metadata = { title: "Recover your account · Dev Tower" };

export default async function RecoverPage() {
  // Already fully signed in: nothing to recover.
  const access = await getAccess();
  if (access?.gate.allowed) redirect("/");
  return <RecoverClient />;
}
