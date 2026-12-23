import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View, type RefreshControlProps, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { c, radius, space, toneColor, touch, type, type Tone } from "./theme";

/** The 390pt column: body padding 16, gap 12. */
export function Screen({ children, refresh, scroll = true }: { children: ReactNode; refresh?: React.ReactElement<RefreshControlProps>; scroll?: boolean }) {
  return (
    <SafeAreaView style={s.safe} edges={["top", "left", "right"]}>
      {scroll ? (
        <ScrollView contentContainerStyle={s.body} refreshControl={refresh} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[s.body, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

type TextProps = { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number };

export const T = {
  Title: ({ children, style }: TextProps) => <Text style={[type.title, { color: c.ink }, style]} accessibilityRole="header">{children}</Text>,
  Heading: ({ children, style }: TextProps) => <Text style={[type.subheading, { color: c.ink }, style]}>{children}</Text>,
  Body: ({ children, style, numberOfLines }: TextProps) => <Text style={[type.body, { color: c.ink }, style]} numberOfLines={numberOfLines}>{children}</Text>,
  Muted: ({ children, style, numberOfLines }: TextProps) => <Text style={[type.bodySm, { color: c["ink-muted"] }, style]} numberOfLines={numberOfLines}>{children}</Text>,
  Label: ({ children, style }: TextProps) => <Text style={[type.label, { color: c["ink-subtle"], textTransform: "uppercase" }, style]}>{children}</Text>,
  Metric: ({ children, style }: TextProps) => <Text style={[type.metric, { color: c.ink }, style]}>{children}</Text>,
};

export function Card({ children, style, tone }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: Tone }) {
  return <View style={[s.card, tone && { borderColor: toneColor[tone].fg }, style]}>{children}</View>;
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  busy,
}: {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  disabled?: boolean;
  busy?: boolean;
}) {
  const v = buttonVariants[variant];
  return (
    <Pressable
      // NativeWind drops style functions on the phone, so it must leave this one alone.
      cssInterop={false}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [s.button, v.box, (disabled || busy) && { opacity: 0.45 }, pressed && { opacity: 0.8 }]}
    >
      {busy ? <ActivityIndicator color={v.text.color} /> : <Text style={[type.subheading, v.text]}>{label}</Text>}
    </Pressable>
  );
}

const buttonVariants = {
  primary: { box: { backgroundColor: c.beacon }, text: { color: c["on-beacon"] } },
  secondary: { box: { backgroundColor: c["surface-raised"], borderWidth: 1, borderColor: c["line-control"] }, text: { color: c.ink } },
  danger: { box: { backgroundColor: c.danger }, text: { color: c["on-danger"] } },
  ghost: { box: { backgroundColor: "transparent" }, text: { color: c["beacon-ink"] } },
};

export function Badge({ label, tone = "muted" }: { label: string; tone?: Tone }) {
  return (
    <View style={[s.badge, { backgroundColor: toneColor[tone].bg }]}>
      <Text style={[type.label, { color: toneColor[tone].fg }]}>{label}</Text>
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[s.chip, selected && { backgroundColor: c["beacon-soft"], borderColor: c.beacon }]}
    >
      <Text style={[type.label, { color: selected ? c["beacon-ink"] : c["ink-muted"] }]}>{label}</Text>
    </Pressable>
  );
}

export function Banner({ children, tone = "warn" }: { children: ReactNode; tone?: Tone }) {
  return (
    <View style={[s.banner, { backgroundColor: toneColor[tone].bg, borderColor: toneColor[tone].fg }]} accessibilityRole="alert">
      <Text style={[type.bodySm, { color: toneColor[tone].fg }]}>{children}</Text>
    </View>
  );
}

/** A settings row: title, detail and an optional switch. */
export function Row({ title, detail, value, onChange, locked }: { title: string; detail?: string; value?: boolean; onChange?: (v: boolean) => void; locked?: boolean }) {
  return (
    <View style={s.row}>
      <View style={{ flex: 1, gap: 2 }}>
        <T.Body>{title}</T.Body>
        {detail ? <T.Muted>{detail}</T.Muted> : null}
      </View>
      {value !== undefined ? (
        <Switch
          accessibilityLabel={title}
          value={value}
          disabled={locked || !onChange}
          onValueChange={onChange}
          trackColor={{ true: c.beacon, false: c.line }}
          thumbColor={c.ink}
        />
      ) : null}
    </View>
  );
}

/** Loading rows at 44pt. */
export function Skeleton() {
  return (
    <View style={{ gap: 12 }} accessibilityLabel="Loading">
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ height: 44, borderRadius: radius.md, backgroundColor: c.surface }} />
      ))}
    </View>
  );
}

export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: c.bg },
  body: { padding: space[4], gap: space[3] },
  card: { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, padding: space[4], gap: space[2] },
  button: { minHeight: touch, borderRadius: radius.md, paddingHorizontal: space[4], alignItems: "center", justifyContent: "center" },
  badge: { borderRadius: radius.full, paddingHorizontal: space[2], paddingVertical: 2, alignSelf: "flex-start" },
  chip: { minHeight: 32, borderRadius: radius.full, borderWidth: 1, borderColor: c.line, paddingHorizontal: space[3], justifyContent: "center" },
  banner: { borderRadius: radius.md, borderWidth: 1, padding: space[3] },
  row: { minHeight: touch, flexDirection: "row", alignItems: "center", gap: space[3], paddingVertical: space[2] },
  input: {
    minHeight: touch,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c["line-control"],
    backgroundColor: c["surface-sunken"],
    color: c.ink,
    paddingHorizontal: space[3],
    ...type.body,
  },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[3] },
});
