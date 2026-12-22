import type { ReactNode } from "react";
import { PlainFrame } from "@/components/StatusPage";

/** The sign-in page's frame, open to anyone. */
export default function RecoverLayout({ children }: { children: ReactNode }) {
  return <PlainFrame>{children}</PlainFrame>;
}
