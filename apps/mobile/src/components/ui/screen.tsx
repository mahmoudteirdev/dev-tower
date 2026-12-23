import { CaretLeftIcon } from "phosphor-react-native/src/icons/CaretLeft";
import type { ReactNode } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePalette } from "@/lib/palette";
import { Button } from "./button";
import { Icon } from "./icon";
import { Text } from "./text";

/** A screen: an optional way back, a heading that says what's going on, then its sections. */
export function Screen({
  title,
  action,
  onBack,
  refreshing,
  onRefresh,
  children,
}: {
  title: string;
  action?: ReactNode;
  onBack?: () => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const palette = usePalette();
  return (
    <View className="flex-1 bg-bg" style={{ paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
      <ScrollView
        contentContainerClassName="gap-6 px-4 pt-4"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={palette.accent} colors={[palette.accent]} progressBackgroundColor={palette.surface} />
          ) : undefined
        }
      >
        <View className="gap-1">
          {onBack ? (
            <Button variant="ghost" className="-ml-2 self-start px-2" onPress={onBack}>
              <Icon as={CaretLeftIcon} />
              <Text>Back</Text>
            </Button>
          ) : null}
          <View className="flex-row items-center justify-between gap-3">
            <Text variant="title" className="flex-1">
              {title}
            </Text>
            {action}
          </View>
        </View>
        {children}
      </ScrollView>
    </View>
  );
}

/** Loading rows, still: NativeWind 4's animate-* classes keep running after a screen closes. */
export function Skeleton() {
  return (
    <View className="gap-1 pl-3" accessibilityLabel="Loading">
      {[0, 1, 2].map((i) => (
        <View key={i} className="h-16 rounded-sm bg-surface-sunken" />
      ))}
    </View>
  );
}
