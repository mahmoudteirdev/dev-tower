-- CreateTable
CREATE TABLE "dt_security_event" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT,
    "kind" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "method" TEXT,
    "codeHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dt_security_event_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dt_security_event_userId_createdAt_idx" ON "dt_security_event"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "dt_security_event" ADD CONSTRAINT "dt_security_event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
