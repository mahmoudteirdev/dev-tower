import type { ReactNode } from "react";
import { View } from "react-native";
import { cn } from "@/lib/utils";
import { TextClassContext } from "./text";

/** Filled red is for a leak or something already expired; other trouble is tinted. */
export type StripTone = "danger" | "danger-soft" | "warn" | undefined;

const TONES = { danger: "bg-danger", "danger-soft": "bg-danger-soft", warn: "bg-warn-soft" };

export function StripList({ children, label }: { children: ReactNode; label: string }) {
  return (
    <View className="gap-1 pl-3" role="list" aria-label={label}>
      {children}
    </View>
  );
}

/** One project, backup or key. One that needs you takes colour and leaves the line. */
export function Strip({ tone, children }: { tone?: StripTone; children: ReactNode }) {
  return (
    <TextClassContext.Provider value={tone === "danger" ? "text-on-danger" : undefined}>
      <View role="listitem" className={cn("gap-2 rounded-sm bg-surface px-4 py-3", tone && ["-ml-3", TONES[tone]])}>
        {children}
      </View>
    </TextClassContext.Provider>
  );
}
