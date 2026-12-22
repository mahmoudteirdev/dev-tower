import Link from "next/link";
import type { ReactNode } from "react";

/** One thing a project needs, and where to deal with it. */
export interface ProjectIssue {
  text: ReactNode;
  action: string;
  href?: string;
}

/** What issues are worked out from: part of a loaded workspace. */
export interface IssueSource {
  projects: {
    slug: string;
    name: string;
    leak: boolean;
    status: string;
    driftKeys: string[];
    backups: { last: { when: string; failed: boolean } | null; stale: boolean };
  }[];
  sharedHosts: { host: string; projects: string[] }[];
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

function Code({ children }: { children: ReactNode }) {
  return <code className="dt-code">{children}</code>;
}

/** A tab on the same page is a plain link: Next's own wouldn't fire `hashchange`. */
function To({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return href.startsWith("#") ? <a href={href} className={className}>{children}</a> : <Link href={href} className={className}>{children}</Link>;
}

/** What each project needs, worst first: leak, shared host, drift, backup. */
export function issuesByProject({ projects, sharedHosts }: IssueSource, viewer: boolean) {
  const out: Record<string, ProjectIssue[]> = {};
  for (const p of projects) {
    const issues: ProjectIssue[] = [];
    if (p.leak) {
      // The response names keys, so client viewers can't open it.
      issues.push({ text: <><Code>.env</Code> isn&apos;t in <Code>.gitignore</Code></>, action: "Respond", href: viewer ? undefined : `/projects/${p.slug}/leak-response` });
    }
    for (const s of sharedHosts.filter((h) => h.projects.includes(p.name))) {
      const others = s.projects.filter((name) => name !== p.name);
      issues.push({ text: <>Shares <Code>{s.host}</Code> with {others.join(", ")}</>, action: "Open graph", href: "/graph" });
    }
    const n = p.driftKeys.length;
    if (n) {
      const one = n === 1;
      issues.push({
        // Client viewers get counts, never key names.
        text: viewer
          ? `${plural(n, "key")} ${one ? "isn't" : "aren't"} the same in every environment`
          : <><Code>{p.driftKeys[0]}</Code>{one ? " isn't" : ` and ${plural(n - 1, "more key")} aren't`} the same in every environment</>,
        action: "Diff",
        href: viewer ? undefined : `/projects/${p.slug}#env`,
      });
    }
    if (p.backups.last?.failed || p.backups.stale) {
      issues.push({
        text: p.backups.last?.failed ? `The last backup failed (${p.backups.last.when})` : "No backup reached a destination in the last 48 hours",
        action: "Open backups",
        href: `/projects/${p.slug}#backups`,
      });
    }
    if (issues.length) out[p.slug] = issues;
  }
  return out;
}

/** The worst in bold with its button, the rest under it as links. */
export function Issues({ project, issues }: { project: string; issues: ProjectIssue[] }) {
  const [first] = issues;
  return (
    <div className="strip-why">
      <ul>
        {issues.map((x, i) => <li key={i}>{i > 0 && x.href ? <To href={x.href}>{x.text}</To> : x.text}</li>)}
      </ul>
      {first?.href && (
        <To className="dt-btn dt-btn-sm" href={first.href}>
          {first.action}
          <span className="ui-sr-only"> for {project}</span>
        </To>
      )}
    </div>
  );
}
