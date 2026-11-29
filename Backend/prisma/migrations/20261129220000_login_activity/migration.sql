CREATE TYPE "LoginActivityKind" AS ENUM ('PAGE', 'CHANGE', 'EXPORT');

CREATE TABLE "LoginActivity" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "LoginActivityKind" NOT NULL,
    "action" TEXT NOT NULL,
    "path" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LoginActivity_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LoginActivity_sessionId_createdAt_idx" ON "LoginActivity"("sessionId", "createdAt");

ALTER TABLE "LoginActivity" ADD CONSTRAINT "LoginActivity_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "LoginSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
