import * as Linking from "expo-linking";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, Text, View } from "react-native";
import { useLoad, type Pulse as PulseData } from "../../src/load";
import { clock, useSession } from "../../src/session";
import { asTone, c, toneColor, type } from "../../src/theme";
import { Badge, Banner, Button, Card, Chip, Screen, Skeleton, T, s } from "../../src/ui";

export default function Pulse() {
  const { cached, session } = useSession();
  const load = useCallback(() => cached<PulseData>("/api/mobile/pulse"), [cached]);
  const { data, error, refreshing, refresh } = useLoad(load);
  const [critical, setCritical] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const pulse = data?.data;
  const offline = data?.offlineSince ?? null;
  const shown = pulse?.alerts.filter((a) => !critical || a.critical) ?? [];

  return (
    <Screen refresh={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.beacon} />}>
      <View style={s.between}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <T.Title>Pulse</T.Title>
          <Badge label="AAL2" tone="ok" />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Settings"
          onPress={() => router.push("/settings")}
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c["surface-raised"], alignItems: "center", justifyContent: "center" }}
        >
          <Text style={[type.subheading, { color: c.ink }]}>⚙</Text>
        </Pressable>
      </View>

      {offline ? <Banner>Offline · showing data from {clock(offline)}</Banner> : null}
      {error ? <Banner tone="danger">{error}</Banner> : null}
      {!pulse && !error ? <Skeleton /> : null}

      {pulse ? (
        <>
          <Card>
            <T.Label>Projects healthy</T.Label>
            <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
              <T.Metric>
                {pulse.healthy.ok} / {pulse.healthy.total}
              </T.Metric>
              {pulse.healthy.needYou ? <T.Muted style={{ color: c.warn }}>{pulse.healthy.needYou} need you</T.Muted> : <T.Muted>All clear</T.Muted>}
            </View>
          </Card>

          <View style={{ flexDirection: "row", gap: 8 }}>
            <Chip label="All" selected={!critical} onPress={() => setCritical(false)} />
            <Chip label="Critical" selected={critical} onPress={() => setCritical(true)} />
          </View>

          {shown.length ? (
            shown.map((a) => {
              const expanded = open === a.id;
              return (
                <Card key={a.id} tone={a.critical ? "danger" : undefined}>
                  <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setOpen(expanded ? null : a.id)} style={{ gap: 4, minHeight: 44 }}>
                    <View style={s.between}>
                      <T.Heading style={{ flex: 1, color: toneColor[a.tone].fg }}>{a.title}</T.Heading>
                      <T.Muted>{expanded ? "▴" : "▾"}</T.Muted>
                    </View>
                    <T.Muted>{a.body}</T.Muted>
                  </Pressable>
                  {expanded ? (
                    <>
                      <T.Body>{a.detail}</T.Body>
                      <Button
                        label={a.action}
                        variant={a.critical ? "primary" : "secondary"}
                        disabled={!!offline}
                        onPress={() => {
                          // Leaks and failed backups are answered on the phone; everything else opens the web.
                          const leak = /^\/projects\/([^/]+)\/leak-response$/.exec(a.webPath);
                          const backup = /^\/projects\/([^/#]+)#backups$/.exec(a.webPath);
                          if (leak) router.push({ pathname: "/leak/[project]", params: { project: leak[1]! } });
                          else if (backup) router.push({ pathname: "/incident/[project]", params: { project: backup[1]! } });
                          else if (session) void Linking.openURL(session.api + a.webPath);
                        }}
                      />
                    </>
                  ) : null}
                </Card>
              );
            })
          ) : (
            <Card>
              <T.Heading>Nothing critical</T.Heading>
              <T.Muted>You'll get a push alert if that changes.</T.Muted>
            </Card>
          )}

          <View style={s.between}>
            <T.Label>Coming up</T.Label>
            <Pressable accessibilityRole="link" onPress={() => router.push("/alerts")} style={{ minHeight: 44, justifyContent: "center" }}>
              <T.Muted style={{ color: c["beacon-ink"] }}>All alerts →</T.Muted>
            </Pressable>
          </View>
          <Card>
            {pulse.comingUp.length ? (
              pulse.comingUp.map((u) => (
                <View key={u.id} style={[s.between, { minHeight: 44 }]}>
                  <View style={{ flex: 1 }}>
                    <T.Body numberOfLines={1}>{u.name}</T.Body>
                    <T.Muted>{u.project}</T.Muted>
                  </View>
                  <Badge label={u.label} tone={asTone(u.tone)} />
                </View>
              ))
            ) : (
              <T.Muted>Nothing expires soon.</T.Muted>
            )}
          </Card>

          <T.Muted>{pulse.lastBackup ? `Last backup ${pulse.lastBackup.project} · ${pulse.lastBackup.when} · verified` : "No verified backup yet."}</T.Muted>
        </>
      ) : null}
    </Screen>
  );
}
