-- AlterTable
ALTER TABLE "dt_alert_event" ADD COLUMN     "key" TEXT NOT NULL,
ADD COLUMN     "resolvedAt" TIMESTAMP(3),
ADD COLUMN     "snoozedUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "dt_project_resource_link" ADD COLUMN     "sharedIntentional" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "user" ADD COLUMN     "costBudgetCents" INTEGER;

-- CreateTable
CREATE TABLE "dt_cost_item" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "projectId" TEXT,
    "provider" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "monthlyCents" INTEGER NOT NULL,
    "since" TIMESTAMP(3) NOT NULL,
    "until" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_cost_item_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dt_cost_item_userId_idx" ON "dt_cost_item"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "dt_alert_event_userId_key_key" ON "dt_alert_event"("userId", "key");

-- AddForeignKey
ALTER TABLE "dt_cost_item" ADD CONSTRAINT "dt_cost_item_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_cost_item" ADD CONSTRAINT "dt_cost_item_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "dt_project"("id") ON DELETE SET NULL ON UPDATE CASCADE;

