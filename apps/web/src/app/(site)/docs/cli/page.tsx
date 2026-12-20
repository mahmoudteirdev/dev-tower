import type { Metadata } from "next";
import { DocHead } from "@/components/site/DocStep";

export const metadata: Metadata = { title: "CLI commands · Docs · Dev Tower" };

/** Mirrors `dt --help` in packages/cli/src/index.ts. */
const GROUPS: { title: string; commands: [string, string][] }[] = [
  {
    title: "Account",
    commands: [
      ["dt login [--api <url>] [--no-browser]", "Sign in: approve the code on the web with your Passkey or 2FA."],
      ["dt logout", "Revoke this CLI’s token on the server and forget it."],
      ["dt whoami", "Who you are and which workspaces you can scan into."],
    ],
  },
  {
    title: "Map",
    commands: [
      ["dt scan [path] [--workspace <name>]", "Map the projects in a folder and send their env values to your vault."],
      ["dt scan --dry-run", "Show what would be sent, send nothing."],
    ],
  },
  {
    title: "Guard",
    commands: [
      ["dt guard install", "Add the pre-commit hook to this repository and sync your vault fingerprints."],
      ["dt guard fix", "Ignore staged env files in .gitignore; show where to use process.env instead of a hard-coded key."],
      ["dt guard allow <file:line> --reason \"…\"", "Skip one format match, such as a documented test key. Logged to the project’s History."],
      ["dt guard ci", "Check every tracked file, for CI."],
      ["dt leak scan [path]", "Find your vault values in every commit of a repository. Reports only, changes nothing."],
    ],
  },
  {
    title: "Recovery",
    commands: [
      ["dt restore --kit <folder|file|s3://…>", "Decrypt the newest backup with your 24 words and write a pg_dump file."],
      ["dt restore --kit … --list", "List every backup found there."],
      ["dt restore --kit … --file <name>", "Pick a backup by part of its name."],
      ["dt restore --kit … --to <db url> [--clean]", "Also restore it into that database. A database that already has tables needs --clean."],
      ["dt export open <file.dtx> [--out <file>]", "Decrypt an account export with your 24 words into JSON."],
    ],
  },
];

export default function CliPage() {
  return (
    <>
      <DocHead eyebrow="Reference" title="CLI commands" lead={<>Every dt command. Values are never printed: they show as names, counts or <span className="dt-redact">[REDACTED]</span>.</>} />
      {GROUPS.map((g) => (
        <section key={g.title} className="ui-col" style={{ gap: 12 }}>
          <h2 className="t-heading">{g.title}</h2>
          <div className="dt-panel">
            {g.commands.map(([cmd, what], i) => (
              <div key={cmd} className="ui-col" style={{ gap: 4, padding: "12px 16px", borderTop: i ? "1px solid var(--line)" : undefined }}>
                <code className="t-code" style={{ fontFamily: "var(--font-mono)", fontSize: 13 }}>{cmd}</code>
                <span className="t-sm c-muted">{what}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
      <section className="ui-col" style={{ gap: 8 }}>
        <h2 className="t-heading">Where dt keeps things</h2>
        <p className="t-body c-muted">
          Your sign-in token lives in <code className="dt-code">~/.dev-tower/credentials.json</code>. Set <code className="dt-code">DT_HOME</code> to use another folder.
        </p>
      </section>
    </>
  );
}
