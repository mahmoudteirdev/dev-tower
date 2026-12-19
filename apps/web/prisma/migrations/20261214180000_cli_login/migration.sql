
-- CreateTable
CREATE TABLE "dt_cli_login" (
    "id" TEXT NOT NULL,
    "userCode" TEXT NOT NULL,
    "deviceCodeHash" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "ip" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "userId" TEXT,
    "tokenId" TEXT,
    "lastPollAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_cli_login_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dt_cli_login_userCode_key" ON "dt_cli_login"("userCode");

-- CreateIndex
CREATE UNIQUE INDEX "dt_cli_login_deviceCodeHash_key" ON "dt_cli_login"("deviceCodeHash");

-- AddForeignKey
ALTER TABLE "dt_cli_login" ADD CONSTRAINT "dt_cli_login_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

