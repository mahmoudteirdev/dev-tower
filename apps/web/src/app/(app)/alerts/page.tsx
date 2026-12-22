import { requireWorkspace } from "@/lib/access";
import { canSnooze, syncAlerts } from "@/lib/alerts";
import { atLeast } from "@/lib/members";
import { AlertsView, type AlertItem, type Tab } from "./AlertsView";

const DAY_MS = 86_400_000;
const TABS = ["Upcoming", "Active", "Resolved", "Rules"] as const;

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { user, workspace } = await requireWorkspace();
  const now = new Date();
  const { checkedAt, active, upcoming, snoozed, resolved } = await syncAlerts(user.id, workspace.id, now);
  const want = (await searchParams).tab?.toLowerCase();
  const viewer = !atLeast(workspace.role, "DEVELOPER");
  const asked = TABS.find((t) => t.toLowerCase() === want);

  const tone = (s: string) => (s === "critical" ? "danger" : s === "warning" ? "warn" : "") as AlertItem["tone"];
  const item = (a: (typeof active)[number]): AlertItem => {
    const days = a.dueAt ? Math.max(0, Math.ceil((a.dueAt.getTime() - now.getTime()) / DAY_MS)) : null;
    return {
      key: a.key,
      when: days === null ? "now" : String(days),
      unit: days === null ? "" : days === 1 ? "day" : "days",
      kind: a.kind,
      subject: a.subject,
      title: a.title,
      why: a.why,
      // The leak response names keys, so client viewers can't open it.
      cta: viewer && a.kind === "Leak" ? null : (a.cta ?? null),
      tone: tone(a.severity),
      snoozable: canSnooze(a),
    };
  };

  return (
    <AlertsView
      initialTab={(asked ?? (active.length ? "Active" : "Upcoming")) as Tab}
      checked={checkedAt.toISOString().slice(11, 16)}
      upcoming={upcoming.map(item)}
      active={active.map(item)}
      snoozed={snoozed.map((a) => ({ ...item(a), until: a.until.toISOString().slice(0, 16).replace("T", " ") }))}
      resolved={resolved.map((r) => ({
        key: r.key,
        when: r.resolvedAt.toISOString().slice(5, 10),
        unit: "",
        kind: r.category === "SECURITY" ? "Security" : r.category[0] + r.category.slice(1).toLowerCase(),
        subject: "",
        title: r.title,
        why: r.why,
        cta: null,
        tone: "ok",
        snoozable: false,
      }))}
    />
  );
}
