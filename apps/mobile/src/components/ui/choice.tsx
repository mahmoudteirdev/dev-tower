import { Pressable, View } from "react-native";
import { cn } from "@/lib/utils";
import { Text } from "./text";

/** Pick one of a few: a filter, a project or an environment. */
export function Choices<T extends string>({ label, options, value, onPick }: { label: string; options: readonly (readonly [T, string])[]; value?: T; onPick: (v: T) => void }) {
  return (
    <View role="group" aria-label={label} className="flex-row flex-wrap gap-2">
      {options.map(([key, text]) => (
        <Pressable
          key={key}
          role="button"
          accessibilityState={{ selected: key === value }}
          onPress={() => onPick(key)}
          className={cn("min-h-11 justify-center rounded-md border border-line-control px-3 active:opacity-60", key === value && "border-accent bg-accent-soft")}
        >
          <Text variant="label">{text}</Text>
        </Pressable>
      ))}
    </View>
  );
}
