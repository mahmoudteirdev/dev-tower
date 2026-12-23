import type { ComponentProps } from "react";
import { TextInput, View } from "react-native";
import { usePalette } from "@/lib/palette";
import { cn } from "@/lib/utils";
import { Text } from "./text";

export function Field({ label, className, ...props }: ComponentProps<typeof TextInput> & { label: string }) {
  const palette = usePalette();
  return (
    <View className="gap-1">
      <Text variant="label">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={palette["ink-subtle"]}
        className={cn("min-h-11 rounded-md border border-line-control bg-surface-sunken px-3 text-body text-ink", className)}
        {...props}
      />
    </View>
  );
}

/** The 6 digits from the authenticator app. */
export function CodeField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field
      label="6-digit code from your authenticator app"
      value={value}
      onChangeText={(v) => onChange(v.replace(/\D/g, "").slice(0, 6))}
      placeholder="123456"
      keyboardType="number-pad"
      textContentType="oneTimeCode"
      autoComplete="one-time-code"
    />
  );
}
