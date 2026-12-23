import { router } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { Choices } from "@/components/ui/choice";
import { Notice } from "@/components/ui/notice";
import { Screen, Skeleton } from "@/components/ui/screen";
import { Strip, StripList, type StripTone } from "@/components/ui/strip";
import { Text } from "@/components/ui/text";
import { useLoad, type AlertItem, type Alerts as AlertsData } from "../src/load";
import { useSession } from "../src/session";

type Tab = "upcoming" | "active" | "resolved";
const TABS: { key: Tab; label: string }[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "active", label: "Active" },
  { key: "resolved", label: "Resolved" },
];

const stripTone = (a: AlertItem): StripTone =>
  a.tone === "danger" ? (a.when === "Expired" || /(^|:)leak:/.test(a.key) ? "danger" : "danger-soft") : a.tone === "warn" ? "warn" : undefined;

/** An active alert says how long it's been open, an upcoming one how long is left. */
const when = (tab: Tab, w: string) => (tab === "active" ? (w === "now" ? "Just now" : `${w} ago`) : tab === "upcoming" && w !== "Expired" ? `In ${w}` : w);

export default function Alerts() {
  const { request } = useSession();
  const load = useCallback(() => request<AlertsData>("/api/mobile/alerts"), [request]);
  const { data, error, refreshing, refresh } = useLoad(load);
  const [tab, setTab] = useState<Tab>("active");
  const rows = data?.[tab] ?? [];

  const n = data?.active.length ?? 0;

  return (
    <Screen
      title={!data ? "Alerts" : n ? `${n} ${n === 1 ? "alert needs" : "alerts need"} you` : "Nothing needs you right now"}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      <Choices label="Show" options={TABS.map((t) => [t.key, data ? `${t.label} ${data[t.key].length}` : t.label] as const)} value={tab} onPick={setTab} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {!data && !error ? <Skeleton /> : null}
      {data && rows.length ? (
        <StripList label={tab}>
          {rows.map((a) => (
            <Strip key={a.key} tone={stripTone(a)}>
              <View>
                <Text variant="name">
                  {a.title}
                </Text>
                <Text>{a.body}</Text>
                {tab !== "resolved" ? <Text variant="muted">{when(tab, a.when)}</Text> : null}
              </View>
            </Strip>
          ))}
        </StripList>
      ) : null}
      {data && !rows.length ? (
        <Text>{tab === "active" ? "Leaks, shared hosts and failed backups show here." : tab === "upcoming" ? "Nothing expires soon." : "Nothing resolved in the last 30 days."}</Text>
      ) : null}
    </Screen>
  );
}
