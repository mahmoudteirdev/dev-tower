-- Workspaces. Hand-written so existing data moves: every user gets a Personal
-- workspace (they own it), and their projects, cost items and budget move into it.

-- CreateTable
CREATE TABLE "dt_workspace" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'PERSONAL',
    "ownerId" TEXT NOT NULL,
    "costBudgetCents" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_workspace_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dt_workspace_member" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_workspace_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dt_workspace_invite" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "invitedById" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_workspace_invite_pkey" PRIMARY KEY ("id")
);

-- Backfill: one Personal workspace per user, owned by them.
INSERT INTO "dt_workspace" ("id", "name", "kind", "ownerId", "costBudgetCents")
SELECT 'ws_' || "id", 'Personal', 'PERSONAL', "id", "costBudgetCents" FROM "user";

INSERT INTO "dt_workspace_member" ("id", "workspaceId", "userId", "role")
SELECT 'wm_' || "id", 'ws_' || "id", "id", 'OWNER' FROM "user";

-- Projects move into their owner's Personal workspace.
ALTER TABLE "dt_project" DROP CONSTRAINT "dt_project_userId_fkey";
DROP INDEX "dt_project_userId_slug_key";
ALTER TABLE "dt_project" ADD COLUMN "workspaceId" TEXT;
UPDATE "dt_project" SET "workspaceId" = 'ws_' || "userId";
ALTER TABLE "dt_project" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "dt_project" DROP COLUMN "userId";

-- Cost items too.
ALTER TABLE "dt_cost_item" DROP CONSTRAINT "dt_cost_item_userId_fkey";
DROP INDEX "dt_cost_item_userId_idx";
ALTER TABLE "dt_cost_item" ADD COLUMN "workspaceId" TEXT;
UPDATE "dt_cost_item" SET "workspaceId" = 'ws_' || "userId";
ALTER TABLE "dt_cost_item" ALTER COLUMN "workspaceId" SET NOT NULL;
ALTER TABLE "dt_cost_item" DROP COLUMN "userId";

-- AlterTable (the budget was copied into the workspace above)
ALTER TABLE "user" DROP COLUMN "costBudgetCents",
ADD COLUMN     "deleteAt" TIMESTAMP(3),
ADD COLUMN     "extraSeats" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pendingPlan" TEXT,
ADD COLUMN     "plan" TEXT NOT NULL DEFAULT 'HOBBY',
ADD COLUMN     "renewsAt" TIMESTAMP(3),
ADD COLUMN     "trialEndsAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "dt_workspace_ownerId_idx" ON "dt_workspace"("ownerId");

-- CreateIndex
CREATE INDEX "dt_workspace_member_userId_idx" ON "dt_workspace_member"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "dt_workspace_member_workspaceId_userId_key" ON "dt_workspace_member"("workspaceId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "dt_workspace_invite_tokenHash_key" ON "dt_workspace_invite"("tokenHash");

-- CreateIndex
CREATE INDEX "dt_workspace_invite_workspaceId_idx" ON "dt_workspace_invite"("workspaceId");

-- CreateIndex
CREATE INDEX "dt_cost_item_workspaceId_idx" ON "dt_cost_item"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "dt_project_workspaceId_slug_key" ON "dt_project"("workspaceId", "slug");

-- AddForeignKey
ALTER TABLE "dt_project" ADD CONSTRAINT "dt_project_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "dt_workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_cost_item" ADD CONSTRAINT "dt_cost_item_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "dt_workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_workspace" ADD CONSTRAINT "dt_workspace_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_workspace_member" ADD CONSTRAINT "dt_workspace_member_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "dt_workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_workspace_member" ADD CONSTRAINT "dt_workspace_member_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_workspace_invite" ADD CONSTRAINT "dt_workspace_invite_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "dt_workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
