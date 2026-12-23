import { after, NextResponse } from "next/server";
import { signedAt, type Work } from "@/lib/backup-server";
import { claimWork, localBackupServer, runWork } from "@/lib/backups";

/** Only the site calls this, signed (lib/backup-server). It doesn't exist on the site itself. */
const refused = () => new NextResponse(null, { status: process.env.BACKUP_ONLY ? 401 : 404 });

export async function GET(request: Request) {
  if (!process.env.BACKUP_ONLY || signedAt(request) === null) return refused();
  return NextResponse.json(await localBackupServer());
}

/** Starts the work and answers at once; it goes on after the response. */
export async function POST(request: Request) {
  const body = await request.text();
  const at = process.env.BACKUP_ONLY ? signedAt(request, body) : null;
  if (at === null) return refused();
  const work = JSON.parse(body) as Work;
  if (!(await claimWork(work, at))) return NextResponse.json({ error: "Already started, or no longer waiting." }, { status: 409 });
  after(() => runWork(work));
  return NextResponse.json({ started: work.ids.length }, { status: 202 });
}
