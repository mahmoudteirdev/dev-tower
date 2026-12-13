-- AlterTable
ALTER TABLE "dt_project" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "dt_restore_drill" ADD COLUMN     "safetyRunId" TEXT,
ADD COLUMN     "target" TEXT NOT NULL DEFAULT 'scratch';

-- CreateTable
CREATE TABLE "dt_leak_incident" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "dt_leak_incident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dt_leak_key" (
    "id" TEXT NOT NULL,
    "incidentId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'TODO',
    "leakedVals" TEXT[],
    "leakedHashes" TEXT[],
    "check" TEXT,
    "checkedAt" TIMESTAMP(3),

    CONSTRAINT "dt_leak_key_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dt_shutdown" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "step" INTEGER NOT NULL DEFAULT 1,
    "choices" JSONB NOT NULL DEFAULT '{}',
    "backupRunIds" TEXT[],
    "keepFor" TEXT NOT NULL DEFAULT '1 year',
    "revoked" TEXT[],
    "scheduledFor" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dt_shutdown_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dt_leak_incident_projectId_idx" ON "dt_leak_incident"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "dt_leak_key_incidentId_key_key" ON "dt_leak_key"("incidentId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "dt_shutdown_projectId_key" ON "dt_shutdown"("projectId");

-- AddForeignKey
ALTER TABLE "dt_leak_incident" ADD CONSTRAINT "dt_leak_incident_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "dt_project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_leak_key" ADD CONSTRAINT "dt_leak_key_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "dt_leak_incident"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_shutdown" ADD CONSTRAINT "dt_shutdown_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "dt_project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

