"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** "71 h 12 min", ticking every 30 s; when it reaches zero the page reloads to finish. */
export function TimeLeft({ readyAt, initial }: { readyAt: string; initial: number }) {
  const router = useRouter();
  const [ms, setMs] = useState(initial);
  useEffect(() => {
    const t = setInterval(() => {
      const left = new Date(readyAt).getTime() - Date.now();
      setMs(left);
      if (left <= 0) {
        clearInterval(t);
        router.refresh();
      }
    }, 30_000);
    return () => clearInterval(t);
  }, [readyAt, router]);
  const minutes = Math.max(0, Math.ceil(ms / 60_000));
  return (
    <span className="t-metric" style={{ fontFamily: "var(--font-mono)" }}>
      {Math.floor(minutes / 60)} h {minutes % 60} min
    </span>
  );
}
