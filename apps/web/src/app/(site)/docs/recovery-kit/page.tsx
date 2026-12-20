import type { Metadata } from "next";
import { DocHead, DocStep } from "@/components/site/DocStep";

export const metadata: Metadata = { title: "Recovery Kit and restore · Docs · Dev Tower" };

export default function RecoveryKitDocsPage() {
  return (
    <>
      <DocHead
        eyebrow="Guides"
        title="Recovery Kit and restore"
        lead="Your Recovery Kit is 24 words. Any backup made after you create it opens with them on your own machine, without Dev Tower."
      />

      <section className="ui-col" style={{ gap: 8 }}>
        <h2 className="t-heading">How it works</h2>
        <p className="t-body c-muted">
          Each backup is a pg_dump, gzipped and encrypted with AES-256-GCM under its own random key. That key is sealed twice: once for Dev Tower’s server, so restore drills can prove the backup works, and once for your Recovery Kit’s public key. Only the public key is stored with us; the 24 words never leave you.
        </p>
      </section>

      <DocStep n={1} title="Create the kit">
        <p className="t-body c-muted">
          In Dev Tower, open Backups › Recovery Kit. Write the 24 words down or print the card, and keep it offline. Backups made before the kit exists can only be opened by the server.
        </p>
      </DocStep>

      <DocStep n={2} title="Restore with dt">
        <p className="t-body c-muted">
          Point dt at a folder, a single .dtbk.enc file, or an S3 prefix. For S3, set <code className="dt-code">BACKUP_S3_ACCESS_KEY_ID</code>, <code className="dt-code">BACKUP_S3_SECRET_ACCESS_KEY</code> and <code className="dt-code">BACKUP_S3_REGION</code> (or the usual AWS_* variables). Google Drive backups: download the file first.
        </p>
        <pre className="dt-term">
          <span className="p">$</span> dt restore --kit ./backups --list{"\n"}
          <span className="p">$</span> dt restore --kit ./backups{"\n"}
          Newest of 12 backups: <strong>shop-api-2026-12-20.dtbk.enc</strong>{"\n"}
          <span className="ok">✓</span> decrypted and verified  sha256 9f2c…41ab · 18.4 MB{"\n"}
          <span className="ok">✓</span> pg_dump file written  shop-api-2026-12-20.dump
        </pre>
        <p className="t-body c-muted">
          dt picks the newest backup and checks its SHA-256 before writing a pg_dump file. Wrong words are reported by number, never echoed.
        </p>
      </DocStep>

      <DocStep n={3} title="Load it into a database (optional)">
        <p className="t-body c-muted">
          <code className="dt-code">--to</code> runs pg_restore for you; it needs the PostgreSQL client tools, found through <code className="dt-code">PG_BIN_DIR</code> or your PATH. A database that already has tables is refused unless you add <code className="dt-code">--clean</code>. Leave the password out of the URL and set <code className="dt-code">PGPASSWORD</code> instead, so it stays out of your shell history.
        </p>
        <pre className="dt-term">
          <span className="p">$</span> dt restore --kit ./backups --to postgres://app@localhost/scratch
        </pre>
      </DocStep>

      <section className="ui-col" style={{ gap: 8 }}>
        <h2 className="t-heading">Account exports</h2>
        <p className="t-body c-muted">
          Settings › Account exports your data as a .dtx file sealed with the same kit. <code className="dt-code">dt export open file.dtx</code> turns it into JSON. The JSON holds secret values in plain text, so delete it when you’re done.
        </p>
      </section>
    </>
  );
}
