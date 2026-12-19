-- AlterTable
ALTER TABLE "dt_device_token" ADD COLUMN     "publicKey" TEXT;

-- AlterTable
ALTER TABLE "passkey" ADD COLUMN     "lastUsedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "dt_pair_code" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3),
    "tokenId" TEXT,
    "device" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_pair_code_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dt_pair_code_codeHash_key" ON "dt_pair_code"("codeHash");

-- CreateIndex
CREATE INDEX "dt_pair_code_userId_idx" ON "dt_pair_code"("userId");

-- AddForeignKey
ALTER TABLE "dt_pair_code" ADD CONSTRAINT "dt_pair_code_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

