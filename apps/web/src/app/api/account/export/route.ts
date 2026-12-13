import { NextResponse } from "next/server";
import { z } from "zod";
import { buildExport } from "@/lib/account";
import { requireEnforcedSecurity, securityErrorResponse } from "@/lib/security-gate";
import { requireStepUp } from "@/lib/step-up";

const Body = z.object({ secrets: z.boolean(), audit: z.boolean(), stepUp: z.unknown().optional() });

/** Prepares the export file and sends it straight back; nothing is stored. Secret values need step-up. */
export async function POST(request: Request) {
  try {
    const body = Body.parse(await request.json());
    const { user } = await requireEnforcedSecurity(request.headers);
    if (body.secrets) await requireStepUp(request.headers, "account.export_secrets", body.stepUp);
    const file = await buildExport(user.id, body);
    if (!file) return NextResponse.json({ error: "Create a Recovery Kit first: the export is sealed with its key." }, { status: 409 });
    const name = `devtower-export-${new Date().toISOString().slice(0, 10)}.dtx`;
    return new NextResponse(new Uint8Array(file.buffer), {
      headers: {
        "content-type": "application/octet-stream",
        "content-disposition": `attachment; filename="${name}"`,
        "cache-control": "no-store",
        "x-export-name": name,
      },
    });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
