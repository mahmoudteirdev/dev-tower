import * as Linking from "expo-linking";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import { CaretDownIcon } from "phosphor-react-native/src/icons/CaretDown";
import { CaretUpIcon } from "phosphor-react-native/src/icons/CaretUp";
import { GearSixIcon } from "phosphor-react-native/src/icons/GearSix";
import { Pressable, View } from "react-native";
import { Button } from "@/components/ui/button";
import { Choices } from "@/components/ui/choice";
import { Icon } from "@/components/ui/icon";
import { Notice } from "@/components/ui/notice";
import { Screen, Skeleton } from "@/components/ui/screen";
import { Strip, StripList, type StripTone } from "@/components/ui/strip";
import { Text } from "@/components/ui/text";
import { useLoad, type Pulse as PulseData } from "../../src/load";
import { clock, useSession } from "../../src/session";

function headline(p: PulseData) {
  const n = p.healthy.needYou;
  return !p.healthy.total ? "No projects yet" : n ? `${n} ${n === 1 ? "project needs" : "projects need"} you` : "Nothing needs you right now";
}

const alertTone = (a: PulseData["alerts"][number]): StripTone => (a.id.startsWith("leak:") ? "danger" : a.critical ? "danger-soft" : "warn");
const dueTone = (u: PulseData["comingUp"][number]): StripTone => (u.label === "Expired" ? "danger" : u.tone === "danger" ? "danger-soft" : u.tone === "warn" ? "warn" : undefined);

export default function Pulse() {
  const { cached, session } = useSession();
  const load = useCallback(() => cached<PulseData>("/api/mobile/pulse"), [cached]);
  const { data, error, refreshing, refresh } = useLoad(load);
  const [critical, setCritical] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  const pulse = data?.data;
  const offline = data?.offlineSince ?? null;
  const shown = pulse?.alerts.filter((a) => !critical || a.critical) ?? [];

  const someCritical = !!pulse?.alerts.some((a) => a.critical) && !pulse.alerts.every((a) => a.critical);

  return (
    <Screen
      title={pulse ? headline(pulse) : "Pulse"}
      refreshing={refreshing}
      onRefresh={refresh}
      action={
        <Button variant="ghost" className="w-11 px-0" accessibilityLabel="Settings" onPress={() => router.push("/settings")}>
          <Icon as={GearSixIcon} size={24} />
        </Button>
      }
    >
      {offline ? <Notice>{data?.timedOut ? "Dev Tower timed out" : "Offline"}. Showing data from {clock(offline)}.</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {!pulse && !error ? <Skeleton /> : null}

      {pulse ? (
        <>
          {!pulse.healthy.total ? <Text>Run dt scan in a project folder on your laptop to add it.</Text> : null}
          {pulse.alerts.length ? (
            <View className="gap-3">
              {someCritical ? (
                <Choices label="Show" options={[["all", "All"], ["critical", "Critical"]]} value={critical ? "critical" : "all"} onPick={(v) => setCritical(v === "critical")} />
              ) : null}
              <StripList label="Needs you">
                {shown.map((a) => {
                  const expanded = open === a.id;
                  const tone = alertTone(a);
                  return (
                    <Strip key={a.id} tone={tone}>
                      <Pressable role="button" aria-expanded={expanded} onPress={() => setOpen(expanded ? null : a.id)} className="min-h-11 flex-row items-center gap-3">
                        <View className="flex-1">
                          <Text variant="name">
                            {a.title}
                          </Text>
                          <Text>{a.body}</Text>
                        </View>
                        <Icon as={expanded ? CaretUpIcon : CaretDownIcon} />
                      </Pressable>
                      {expanded ? (
                        <>
                          <Text>{a.detail}</Text>
                          <Button
                            variant={tone === "danger" ? "onDanger" : "outline"}
                            disabled={!!offline}
                            onPress={() => {
                              // Leaks and failed backups are answered on the phone; everything else opens the web.
                              const leak = /^\/projects\/([^/]+)\/leak-response$/.exec(a.webPath);
                              const backup = /^\/projects\/([^/#]+)#backups$/.exec(a.webPath);
                              if (leak) router.push({ pathname: "/leak/[project]", params: { project: leak[1]! } });
                              else if (backup) router.push({ pathname: "/incident/[project]", params: { project: backup[1]! } });
                              else if (session) void Linking.openURL(session.api + a.webPath);
                            }}
                          >
                            <Text>{a.action}</Text>
                          </Button>
                        </>
                      ) : null}
                    </Strip>
                  );
                })}
              </StripList>
            </View>
          ) : null}

          <View className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text variant="heading">Coming up</Text>
              <Button variant="ghost" className="px-0" onPress={() => router.push("/alerts")}>
                <Text>All alerts</Text>
              </Button>
            </View>
            {pulse.comingUp.length ? (
              <StripList label="Coming up">
                {pulse.comingUp.map((u) => (
                  <Strip key={u.id} tone={dueTone(u)}>
                    <View className="flex-row items-center gap-3">
                      <View className="flex-1">
                        <Text variant="name">
                          {u.name}
                        </Text>
                        <Text variant="muted">{u.project}</Text>
                      </View>
                      <Text>{u.label === "Expired" ? u.label : `Expires in ${u.label}`}</Text>
                    </View>
                  </Strip>
                ))}
              </StripList>
            ) : (
              <Text variant="muted">Nothing expires soon.</Text>
            )}
          </View>

          <Text variant="muted">{pulse.lastBackup ? `Last backup uploaded: ${pulse.lastBackup.project}, ${pulse.lastBackup.when}.` : "No backup has been uploaded yet."}</Text>
        </>
      ) : null}
    </Screen>
  );
}
