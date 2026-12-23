import { after, NextResponse } from "next/server";
import { signedAt, type Work } from "@/lib/backup-work";
import { claimWork, runWork } from "@/lib/backups";

/** Only the site itself calls this (lib/backup-work). Answers at once; the work goes on after the response. */
export async function POST(request: Request) {
  const body = await request.text();
  const at = signedAt(request, body);
  if (at === null) return new NextResponse(null, { status: 401 });
  const work = JSON.parse(body) as Work;
  if (!(await claimWork(work, at))) return NextResponse.json({ error: "Already started, or no longer waiting." }, { status: 409 });
  after(() => runWork(work));
  return NextResponse.json({ started: true }, { status: 202 });
}
