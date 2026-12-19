import { parseArgs } from "node:util";
import { allowFinding, ci, fix, install, run } from "./guard";
import { leakScan } from "./leak";
import { login, logout, whoami } from "./login";
import { c, CliError, say } from "./out";
import { exportOpen, restore } from "./restore";
import { scan } from "./scan";

const VERSION = "0.1.0";

const HELP = `${c.bold("dt")} · Dev Tower CLI ${c.dim(VERSION)}

  dt login [--api <url>] [--no-browser]   Sign in: approve the code on the web with Passkey or 2FA
  dt logout                               Revoke this CLI's token and forget it
  dt whoami                               Who you are and which workspaces you can scan into

  dt scan [path] [--workspace <name>]     Map projects in a folder and send their env values to your vault
           [--dry-run]                    Show what would be sent, send nothing

  dt guard install                        Add the pre-commit hook here and sync your vault fingerprints
  dt guard fix                            Ignore staged env files; show where to use process.env
  dt guard allow <file:line> --reason ""  Skip one format match; logged to project History
  dt guard ci                             Check every tracked file (for CI)

  dt restore --kit <folder|file|s3://…>   Decrypt the newest backup with your 24 words; writes a pg_dump file
           [--list] [--file <name>]       See every backup, or pick one by part of its name
           [--to <db url>] [--clean]      Also restore it there (refuses a database with tables without --clean)
  dt export open <file.dtx> [--out <f>]   Decrypt an account export with your 24 words into JSON
  dt leak scan [path]                     Find your vault values in every commit of a repo (report only)

Signed-in state lives in ~/.dev-tower. DT_API_URL points dt at another server.`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      api: { type: "string" },
      workspace: { type: "string" },
      reason: { type: "string" },
      kit: { type: "string" },
      file: { type: "string" },
      out: { type: "string" },
      to: { type: "string" },
      list: { type: "boolean", default: false },
      clean: { type: "boolean", default: false },
      "dry-run": { type: "boolean", default: false },
      "no-browser": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      version: { type: "boolean", short: "v", default: false },
    },
  });
  const [cmd, sub, arg] = positionals;
  if (values.version) return say(VERSION);
  if (values.help || !cmd || cmd === "help") return say(HELP);

  switch (cmd) {
    case "login":
      return login({ api: values.api, browser: !values["no-browser"] });
    case "logout":
      return logout();
    case "whoami":
      return whoami();
    case "scan":
      return scan({ path: sub, workspace: values.workspace, dryRun: values["dry-run"] });
    case "guard":
      if (sub === "install") return install();
      if (sub === "run") return run();
      if (sub === "fix") return fix();
      if (sub === "ci") return ci();
      if (sub === "allow") return allowFinding(arg, values.reason);
      throw new CliError(`dt guard ${sub ?? ""} isn't a command. Try dt guard install, fix, allow or ci.`);
    case "restore":
      if (values.kit === undefined) throw new CliError("dt restore works with your Recovery Kit: dt restore --kit <folder | file | s3://bucket/prefix>");
      return restore({ source: values.kit || sub, file: values.file, list: values.list, out: values.out, to: values.to, clean: values.clean });
    case "export":
      if (sub !== "open") throw new CliError("Try dt export open <file.dtx>.");
      return exportOpen({ file: arg, out: values.out });
    case "leak":
      if (sub !== "scan") throw new CliError("Try dt leak scan [path].");
      return leakScan({ path: arg });
    default:
      throw new CliError(`dt ${cmd} isn't a command. Run dt help to see them.`);
  }
}

main().catch((err: unknown) => {
  if (err instanceof CliError || (err as { code?: string })?.code?.startsWith("ERR_PARSE_ARGS")) {
    console.error(`${c.err("✕")} ${(err as Error).message}`);
  } else {
    console.error(err);
  }
  process.exitCode = 1;
});
