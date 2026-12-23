import type { ReactNode } from "react";
import { View } from "react-native";
import { cn } from "@/lib/utils";
import { Text } from "./text";

const TONES = { danger: "bg-danger-soft", warn: "bg-warn-soft", ok: "bg-ok-soft" };

export function Notice({ children, tone = "warn" }: { children: ReactNode; tone?: keyof typeof TONES }) {
  return (
    <View role="alert" className={cn("rounded-sm px-4 py-3", TONES[tone])}>
      <Text>{children}</Text>
    </View>
  );
}
