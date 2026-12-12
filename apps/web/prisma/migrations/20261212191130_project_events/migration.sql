-- CreateTable
CREATE TABLE "dt_project_event" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "via" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "what" TEXT NOT NULL,
    "environment" TEXT,
    "fingerprint" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_project_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dt_project_event_projectId_createdAt_idx" ON "dt_project_event"("projectId", "createdAt");

-- AddForeignKey
ALTER TABLE "dt_project_event" ADD CONSTRAINT "dt_project_event_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "dt_project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
