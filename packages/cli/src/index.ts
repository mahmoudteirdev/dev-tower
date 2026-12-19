import { parseArgs } from "node:util";
import { allowFinding, ci, fix, install, run } from "./guard";
import { login, logout, whoami } from "./login";
import { c, CliError, say } from "./out";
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

Signed-in state lives in ~/.dev-tower. DT_API_URL points dt at another server.`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      api: { type: "string" },
      workspace: { type: "string" },
      reason: { type: "string" },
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
