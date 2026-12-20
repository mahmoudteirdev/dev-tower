import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

/** Loads on mount, when the screen comes back into view, and on pull-to-refresh. `load` must be stable. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const last = useRef(0);

  const run = useCallback(
    async (pull: boolean) => {
      last.current = Date.now();
      if (pull) setRefreshing(true);
      try {
        setData(await load());
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong.");
      } finally {
        setRefreshing(false);
      }
    },
    [load],
  );

  // Mount loads on its own: a screen shown by a sign-in redirect may get no focus event.
  useEffect(() => {
    void run(false);
  }, [run]);
  useFocusEffect(
    useCallback(() => {
      if (Date.now() - last.current > 2000) void run(false);
    }, [run]),
  );

  // `reload` runs quietly (polling, after an action); `refresh` shows the pull-to-refresh spinner.
  const reload = useCallback(() => void run(false), [run]);
  return { data, error, refreshing, refresh: () => void run(true), reload };
}

// What the server's /api/mobile routes return (see apps/web/src/lib/mobile.ts).

export type Pulse = {
  checkedAt: string;
  healthy: { ok: number; total: number; needYou: number };
  alerts: { id: string; critical: boolean; tone: "danger" | "warn"; title: string; body: string; detail: string; webPath: string; action: string }[];
  comingUp: { id: string; name: string; project: string; label: string; tone: string }[];
  lastBackup: { project: string; when: string } | null;
};

export type AlertItem = { key: string; when: string; tone: string; title: string; body: string };
export type Alerts = { checkedAt: string; upcoming: AlertItem[]; active: AlertItem[]; resolved: AlertItem[] };

export type ProjectRow = { slug: string; name: string; chain: string; status: string; tone: string; backup: string; drift: string };
export type Projects = { checkedAt: string; projects: ProjectRow[] };

export type Prefs = { backups: boolean; projectNames: boolean };
export type Settings = {
  user: { name: string; email: string };
  device: { label: string; pairedAt: string; pushRegistered: boolean };
  prefs: Prefs;
};

export type VaultData = {
  projects: { slug: string; name: string; envs: Record<"production" | "preview" | "local", string[]> }[];
  unlocked: { project: string; until: string } | null;
  clipboardSeconds: number;
};

export type LeakKeyState = "TODO" | "ROTATED" | "UPDATED" | "DEAD" | "SKIPPED";
export type LeakData = {
  project: { slug: string; name: string };
  incident: {
    opened: string;
    keys: { key: string; state: LeakKeyState; console: { name: string; url: string } | null; envs: string[]; sameEverywhere: boolean; check: string | null }[];
  } | null;
};

export type BackupData = {
  project: { slug: string; name: string };
  canRun: boolean;
  source: string | null;
  destinations: string[];
  run: {
    number: number;
    status: "RUNNING" | "OK" | "PARTIAL" | "FAILED";
    when: string;
    started: string;
    size: string | null;
    fingerprint: string | null;
    what: string;
    uploads: { label: string; ok: boolean }[];
    timeline: { at: string; what: string }[];
    acknowledged: boolean;
  } | null;
};

export type AssistantReply = { text: string; provider: "anthropic" | "google" | "openai"; redacted: number; keys: string[] };
