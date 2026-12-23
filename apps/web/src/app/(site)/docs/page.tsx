import type { Metadata } from "next";
import Link from "next/link";
import { DocHead, DocStep } from "@/components/site/DocStep";

export const metadata: Metadata = { title: "Quickstart · Docs · Dev Tower" };

export default function QuickstartPage() {
  return (
    <>
      <DocHead
        title="Quickstart"
        lead="From zero to a map of every app, host and database in about five minutes. You need Node, pnpm and a browser that can use a Passkey."
      />

      <DocStep n={1} title="Get the CLI">
        <p className="t-body">
          The dt CLI isn’t on npm yet. Build it once from a clone of the Dev Tower repository, then point a <code className="dt-code">dt</code> alias at it so it runs from any folder.
        </p>
        <pre className="dt-term">
          <span className="p">$</span> cd dev-tower{"\n"}
          <span className="p">$</span> pnpm install{"\n"}
          <span className="p">$</span> pnpm --filter @dev-tower/cli build{"\n"}
          <span className="p">$</span> {'alias dt="node $PWD/packages/cli/dist/dt.mjs"'}{"\n"}
          <span className="p">$</span> dt --help
        </pre>
      </DocStep>

      <DocStep n={2} title="Sign in">
        <p className="t-body">
          Prints a link and a code. Open the link, check the code matches, and approve with your Passkey or 2FA code. The token is saved in <code className="dt-code">~/.dev-tower</code>. If you run Dev Tower yourself, add <code className="dt-code">--api &lt;your address&gt;</code> once; dt remembers it.
        </p>
        <pre className="dt-term">
          <span className="p">$</span> dt login{"\n"}
          Open this page and check the code matches your terminal:{"\n"}
          {"  "}https://dev-tower.vercel.app/cli/approve?code=K7QD-M2XP{"\n\n"}
          {"  "}Code  <span className="v">K7QD-M2XP</span>   <span className="d">expires in 10 min</span>{"\n\n"}
          <span className="ok">✓</span> Signed in as Sam &lt;sam@example.com&gt;
        </pre>
      </DocStep>

      <DocStep n={3} title="Scan your code folder">
        <p className="t-body">
          Reads package.json, .env files, Prisma schemas, Vercel and Wrangler config. Add <code className="dt-code">--dry-run</code> to see what would be sent without sending anything.
        </p>
        <pre className="dt-term">
          <span className="p">$</span> dt scan ~/code{"\n"}
          <span className="ok">✓</span> shop-api   Next.js · vercel · 2 resources · 9 env values → vault{"\n"}
          <span className="ok">✓</span> blog-cms   Astro · cloudflare · 1 resource · 4 env values → vault{"\n\n"}
          <span className="warn">!</span> <span className="err">SHARED</span> neon host ep-quiet-lake-42  used by blog-cms, portfolio
        </pre>
      </DocStep>

      <DocStep n={4} title="Guard your commits">
        <p className="t-body">
          Run it inside a repository. It adds a pre-commit hook that blocks env files and any of your vault values from being committed.
        </p>
        <pre className="dt-term">
          <span className="p">$</span> cd ~/code/shop-api{"\n"}
          <span className="p">$</span> dt guard install
        </pre>
      </DocStep>

      <section className="ui-col" style={{ gap: 10 }}>
        <h2 className="t-heading">Before your first backup, create your Recovery Kit</h2>
        <p className="t-body">
          Your 24 words open your backups without Dev Tower. Keep them somewhere safe and offline. <Link href="/docs/recovery-kit">How the Recovery Kit works</Link>
        </p>
      </section>

      <section className="ui-col" style={{ gap: 12 }}>
        <h2 className="t-heading">Next</h2>
        <dl className="s-defs">
          <div>
            <dt><Link href="/docs/mcp">Connect an AI agent</Link></dt>
            <dd>Scoped, read-only MCP tokens for Claude and others.</dd>
          </div>
          <div>
            <dt><Link href="/docs/recovery-kit">Restore a backup</Link></dt>
            <dd>dt restore --kit, with or without Dev Tower.</dd>
          </div>
          <div>
            <dt><Link href="/docs/cli">Every CLI command</Link></dt>
            <dd>login, scan, guard, restore, export and leak scan.</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
