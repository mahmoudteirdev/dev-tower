import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { Field } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { Screen, Skeleton } from "@/components/ui/screen";
import { Strip, StripList, type StripTone } from "@/components/ui/strip";
import { Text } from "@/components/ui/text";
import { useLoad, type Projects as ProjectsData } from "../../src/load";
import { clock, useSession } from "../../src/session";

const stripTone = (tone: string): StripTone => (tone === "danger" || tone === "danger-soft" || tone === "warn" ? tone : undefined);

export default function Projects() {
  const { cached } = useSession();
  const load = useCallback(() => cached<ProjectsData>("/api/mobile/projects"), [cached]);
  const { data, error, refreshing, refresh } = useLoad(load);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const all = data?.data.projects ?? [];
  const shown = all.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const offline = data?.offlineSince ?? null;

  const waiting = all.filter((p) => stripTone(p.tone)).length;

  return (
    <Screen
      title={!data ? "Projects" : !all.length ? "No projects yet" : `${all.length} ${all.length === 1 ? "project" : "projects"}${waiting ? `, ${waiting} ${waiting === 1 ? "needs" : "need"} you` : ""}`}
      refreshing={refreshing}
      onRefresh={refresh}
    >
      {offline ? <Notice>{data?.timedOut ? "Dev Tower timed out" : "Offline"}. Showing data from {clock(offline)}.</Notice> : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {!data && !error ? <Skeleton /> : null}
      {all.length ? <Field label="Search projects" value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} /> : null}
      {data && !shown.length ? (
        <Text>{q.trim() ? `No projects match "${q.trim()}".` : "Run dt scan in a project folder on your laptop to add it."}</Text>
      ) : null}
      {shown.length ? (
        <StripList label="Projects">
          {shown.map((p) => {
            const expanded = open === p.slug;
            return (
              <Strip key={p.slug} tone={stripTone(p.tone)}>
                <Pressable role="button" aria-expanded={expanded} onPress={() => setOpen(expanded ? null : p.slug)} className="min-h-11 flex-row items-center gap-3">
                  <View className="flex-1">
                    <Text variant="name">
                      {p.name}
                    </Text>
                    <Text variant="muted">{p.chain}</Text>
                  </View>
                  <Text>{p.status}</Text>
                </Pressable>
                {expanded ? (
                  <View className="gap-1">
                    <Fact name="Last backup" value={p.backup} />
                    <Fact name="Env drift" value={p.drift} />
                  </View>
                ) : null}
              </Strip>
            );
          })}
        </StripList>
      ) : null}
    </Screen>
  );
}

function Fact({ name, value }: { name: string; value: string }) {
  return (
    <View className="flex-row justify-between gap-3">
      <Text variant="muted">{name}</Text>
      <Text className="flex-1 text-right">{value}</Text>
    </View>
  );
}
