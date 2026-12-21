-- CreateTable
CREATE TABLE "dt_account_recovery" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "confirmTokenHash" TEXT NOT NULL,
    "cancelTokenHash" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_account_recovery_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dt_account_recovery_confirmTokenHash_key" ON "dt_account_recovery"("confirmTokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "dt_account_recovery_cancelTokenHash_key" ON "dt_account_recovery"("cancelTokenHash");

-- CreateIndex
CREATE INDEX "dt_account_recovery_userId_idx" ON "dt_account_recovery"("userId");

-- AddForeignKey
ALTER TABLE "dt_account_recovery" ADD CONSTRAINT "dt_account_recovery_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
