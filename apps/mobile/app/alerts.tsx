import { router } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, View } from "react-native";
import { useLoad, type Alerts as AlertsData } from "../src/load";
import { useSession } from "../src/session";
import { asTone, c, toneColor } from "../src/theme";
import { Banner, Button, Card, Chip, Screen, Skeleton, T, s } from "../src/ui";

type Tab = "upcoming" | "active" | "resolved";
const TABS: { key: Tab; label: string }[] = [
  { key: "upcoming", label: "Upcoming" },
  { key: "active", label: "Active" },
  { key: "resolved", label: "Resolved" },
];

export default function Alerts() {
  const { request } = useSession();
  const load = useCallback(() => request<AlertsData>("/api/mobile/alerts"), [request]);
  const { data, error, refreshing, refresh } = useLoad(load);
  const [tab, setTab] = useState<Tab>("active");
  const rows = data?.[tab] ?? [];

  return (
    <Screen refresh={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.beacon} />}>
      <View style={s.between}>
        <T.Title>Alerts</T.Title>
        <Button label="Done" variant="ghost" onPress={() => router.back()} />
      </View>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        {TABS.map((t) => (
          <Chip key={t.key} label={`${t.label} · ${data?.[t.key].length ?? "–"}`} selected={tab === t.key} onPress={() => setTab(t.key)} />
        ))}
      </View>
      {error ? <Banner tone="danger">{error}</Banner> : null}
      {!data && !error ? <Skeleton /> : null}
      {data ? (
        <Card>
          {rows.length ? (
            rows.map((a) => (
              <View key={a.key} style={{ flexDirection: "row", gap: 12, minHeight: 44, paddingVertical: 4 }}>
                <T.Muted style={{ width: 56, color: toneColor[asTone(a.tone)].fg }}>{a.when}</T.Muted>
                <View style={{ flex: 1, gap: 2 }}>
                  <T.Body>{a.title}</T.Body>
                  <T.Muted>{a.body}</T.Muted>
                </View>
              </View>
            ))
          ) : (
            <T.Muted>{tab === "active" ? "Nothing needs you right now." : tab === "upcoming" ? "Nothing expires soon." : "Nothing resolved in the last 30 days."}</T.Muted>
          )}
        </Card>
      ) : null}
      <T.Muted>Upcoming alerts are predictions from usage trends and expiry dates. Change rules on the web: Alerts → Rules.</T.Muted>
    </Screen>
  );
}
