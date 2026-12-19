import { useCallback, useState } from "react";
import { Pressable, RefreshControl, TextInput, View } from "react-native";
import { useLoad, type Projects as ProjectsData } from "../../src/load";
import { clock, useSession } from "../../src/session";
import { asTone, c } from "../../src/theme";
import { Badge, Banner, Card, Screen, Skeleton, T, s } from "../../src/ui";

const STATUS: Record<string, string> = { HEALTHY: "Healthy", LEAK: "Leak", "SHARED HOST": "Shared host", DRIFT: "Drift", STALE: "Stale" };

export default function Projects() {
  const { cached } = useSession();
  const load = useCallback(() => cached<ProjectsData>("/api/mobile/projects"), [cached]);
  const { data, error, refreshing, refresh } = useLoad(load);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const all = data?.data.projects ?? [];
  const shown = all.filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const offline = data?.offlineSince ?? null;

  return (
    <Screen refresh={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.beacon} />}>
      <T.Title>Projects{data ? ` · ${all.length}` : ""}</T.Title>
      {offline ? <Banner>Offline · showing data from {clock(offline)}</Banner> : null}
      {error ? <Banner tone="danger">{error}</Banner> : null}
      <TextInput
        style={s.input}
        value={q}
        onChangeText={setQ}
        placeholder="Search projects"
        placeholderTextColor={c["ink-subtle"]}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Search projects"
      />
      {!data && !error ? <Skeleton /> : null}
      {data && !shown.length ? (
        <Card>
          <T.Heading>{q.trim() ? `No projects match "${q.trim()}"` : "No projects yet"}</T.Heading>
          <T.Muted>Run dt scan on your laptop to add it.</T.Muted>
        </Card>
      ) : null}
      {shown.map((p) => {
        const expanded = open === p.slug;
        return (
          <Card key={p.slug}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setOpen(expanded ? null : p.slug)} style={[s.between, { minHeight: 44 }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <T.Heading numberOfLines={1}>{p.name}</T.Heading>
                <T.Muted numberOfLines={1}>{p.chain}</T.Muted>
              </View>
              <Badge label={STATUS[p.status] ?? p.status} tone={asTone(p.tone)} />
            </Pressable>
            {expanded ? (
              <View style={{ gap: 4 }}>
                <View style={s.between}>
                  <T.Muted>Last backup</T.Muted>
                  <T.Body>{p.backup}</T.Body>
                </View>
                <View style={s.between}>
                  <T.Muted>Env drift</T.Muted>
                  <T.Body>{p.drift}</T.Body>
                </View>
              </View>
            ) : null}
          </Card>
        );
      })}
    </Screen>
  );
}
