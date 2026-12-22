-- AlterTable
ALTER TABLE "dt_backup_snapshot" ADD COLUMN     "storageId" TEXT;

-- CreateTable
CREATE TABLE "dt_storage_connection" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "bucket" TEXT,
    "region" TEXT,
    "endpoint" TEXT,
    "accessKeyId" TEXT,
    "email" TEXT,
    "folderId" TEXT,
    "secret" TEXT NOT NULL,
    "expiredAt" TIMESTAMP(3),
    "testedAt" TIMESTAMP(3),
    "testError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_storage_connection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dt_storage_connection_workspaceId_kind_key" ON "dt_storage_connection"("workspaceId", "kind");

-- AddForeignKey
ALTER TABLE "dt_storage_connection" ADD CONSTRAINT "dt_storage_connection_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "dt_workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
