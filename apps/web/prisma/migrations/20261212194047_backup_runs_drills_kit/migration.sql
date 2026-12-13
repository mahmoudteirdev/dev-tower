-- AlterTable
ALTER TABLE "dt_backup_snapshot" ADD COLUMN     "error" TEXT,
ADD COLUMN     "runId" TEXT;

-- CreateTable
CREATE TABLE "dt_backup_run" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "jobId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "stage" TEXT,
    "error" TEXT,
    "log" TEXT NOT NULL DEFAULT '',
    "plaintextSha256" TEXT,
    "bytes" INTEGER,
    "tables" JSONB,
    "kitId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "dt_backup_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dt_restore_drill" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "source" TEXT,
    "tables" INTEGER,
    "rows" INTEGER,
    "mismatches" JSONB,
    "error" TEXT,
    "log" TEXT NOT NULL DEFAULT '',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "dt_restore_drill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dt_recovery_kit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kitId" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmedAt" TIMESTAMP(3),

    CONSTRAINT "dt_recovery_kit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dt_backup_run_jobId_startedAt_idx" ON "dt_backup_run"("jobId", "startedAt");

-- CreateIndex
CREATE INDEX "dt_restore_drill_runId_startedAt_idx" ON "dt_restore_drill"("runId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "dt_recovery_kit_userId_key" ON "dt_recovery_kit"("userId");

-- AddForeignKey
ALTER TABLE "dt_backup_snapshot" ADD CONSTRAINT "dt_backup_snapshot_runId_fkey" FOREIGN KEY ("runId") REFERENCES "dt_backup_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_backup_run" ADD CONSTRAINT "dt_backup_run_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "dt_backup_job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_restore_drill" ADD CONSTRAINT "dt_restore_drill_runId_fkey" FOREIGN KEY ("runId") REFERENCES "dt_backup_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_recovery_kit" ADD CONSTRAINT "dt_recovery_kit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
