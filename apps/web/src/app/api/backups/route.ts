import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/db";
import { visibleTo } from "@/lib/members";
import {
  requireEnforcedSecurity,
  securityErrorResponse,
  verifyDeviceBearerToken,
} from "@/lib/security-gate";

const RecordBackupSchema = z.object({
  jobId: z.string().min(1),
  target: z.enum(["s3", "google_drive"]),
  remoteKey: z.string().min(1),
  remoteId: z.string().optional(),
  plaintextSha256: z.string().min(32),
  encryptedBytes: z.number().int().positive(),
  status: z.enum(["VERIFIED", "UPLOADED", "FAILED"]),
});

export async function GET(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");
    let userId: string;
    if (authHeader?.startsWith("Bearer ")) {
      userId = (await verifyDeviceBearerToken(authHeader)).userId;
    } else {
      userId = (await requireEnforcedSecurity(request.headers)).user.id;
    }

    const snapshots = await prisma.backupSnapshot.findMany({
      where: { job: { project: visibleTo(userId) } },
      include: {
        job: {
          include: {
            project: { select: { id: true, name: true } },
            resource: { select: { id: true, provider: true, host: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({ snapshots });
  } catch (err) {
    return securityErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization");
    let userId: string;
    if (authHeader?.startsWith("Bearer ")) {
      userId = (await verifyDeviceBearerToken(authHeader)).userId;
    } else {
      userId = (await requireEnforcedSecurity(request.headers)).user.id;
    }

    const body = RecordBackupSchema.parse(await request.json());
    const job = await prisma.backupJob.findFirst({
      where: { id: body.jobId, project: visibleTo(userId, "DEVELOPER") },
    });
    if (!job) {
      return NextResponse.json({ error: "Backup job not found" }, { status: 404 });
    }

    const snapshot = await prisma.backupSnapshot.create({
      data: {
        jobId: body.jobId,
        target: body.target,
        remoteKey: body.remoteKey,
        remoteId: body.remoteId,
        plaintextSha256: body.plaintextSha256,
        encryptedBytes: body.encryptedBytes,
        status: body.status,
        restoreTestedAt: body.status === "VERIFIED" ? new Date() : null,
      },
    });

    return NextResponse.json({ snapshot });
  } catch (err) {
    return securityErrorResponse(err);
  }
}
