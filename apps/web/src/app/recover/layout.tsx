import type { ReactNode } from "react";
import { PlainFrame } from "@/components/StatusPage";

/** Auth-Recover / Auth-RecoverEmail: the sign-in page's frame, open to anyone. */
export default function RecoverLayout({ children }: { children: ReactNode }) {
  return <PlainFrame>{children}</PlainFrame>;
}
