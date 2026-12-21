CREATE TABLE "AiGenerationJob" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'queued',
  "request" JSONB NOT NULL,
  "result" TEXT,
  "error" TEXT,
  "model" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "AiGenerationJob_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AiGenerationJob_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AiGenerationJob_userId_createdAt_idx"
  ON "AiGenerationJob"("userId", "createdAt");
CREATE INDEX "AiGenerationJob_status_updatedAt_idx"
  ON "AiGenerationJob"("status", "updatedAt");