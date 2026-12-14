-- AlterTable
ALTER TABLE "dt_mcp_audit_log" ADD COLUMN     "client" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "result" TEXT NOT NULL DEFAULT 'OK',
ADD COLUMN     "summary" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "tokenId" TEXT;

-- CreateTable
CREATE TABLE "dt_ai_provider_key" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "encryptedKey" TEXT NOT NULL,
    "keyPrefix" TEXT NOT NULL,
    "modelId" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "dt_ai_provider_key_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dt_ai_request" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "redacted" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_ai_request_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dt_ai_provider_key_userId_provider_key" ON "dt_ai_provider_key"("userId", "provider");

-- CreateIndex
CREATE INDEX "dt_ai_request_userId_createdAt_idx" ON "dt_ai_request"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "dt_mcp_audit_log_tokenId_idx" ON "dt_mcp_audit_log"("tokenId");

-- AddForeignKey
ALTER TABLE "dt_mcp_audit_log" ADD CONSTRAINT "dt_mcp_audit_log_tokenId_fkey" FOREIGN KEY ("tokenId") REFERENCES "dt_device_token"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_ai_provider_key" ADD CONSTRAINT "dt_ai_provider_key_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dt_ai_request" ADD CONSTRAINT "dt_ai_request_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

