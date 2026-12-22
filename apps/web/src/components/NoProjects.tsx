import { CopyCommand } from "@/components/CopyCommand";

const SCAN = "dt scan ~/code";

/** Where the projects would be, when there are none. */
export function NoProjects({ viewer }: { viewer?: boolean }) {
  if (viewer) return <p className="t-body c-muted" style={{ margin: 0 }}>They appear here once someone on the team scans them.</p>;
  return (
    <div className="ui-col" style={{ alignItems: "flex-start", gap: 12 }}>
      <p className="t-body" style={{ margin: 0 }}>
        Run <code className="dt-code">{SCAN}</code> to map your projects. It finds each one, its hosting and databases, and stores .env values encrypted.
      </p>
      <CopyCommand command={SCAN} label={SCAN} />
    </div>
  );
}
