-- Additive provider-level AI usage and shared public-AI rate-limit ledgers.
-- Existing AiUsage rows, customer credit balances and transactions are untouched.
CREATE TABLE "AiProviderCall" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "operation" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'app',
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "totalTokens" INTEGER,
    "inputChars" INTEGER,
    "outputChars" INTEGER,
    "estimatedCostMicros" INTEGER,
    "costMethod" TEXT NOT NULL DEFAULT 'unknown',
    "durationMs" INTEGER NOT NULL DEFAULT 0,
    "errorCode" TEXT,
    "gatewayLogId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiProviderCall_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AiProviderCall_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "AiProviderCall_userId_createdAt_idx"
  ON "AiProviderCall"("userId", "createdAt");
CREATE INDEX "AiProviderCall_operation_createdAt_idx"
  ON "AiProviderCall"("operation", "createdAt");
CREATE INDEX "AiProviderCall_provider_model_createdAt_idx"
  ON "AiProviderCall"("provider", "model", "createdAt");
CREATE INDEX "AiProviderCall_source_createdAt_idx"
  ON "AiProviderCall"("source", "createdAt");

CREATE TABLE "AiRateLimitBucket" (
    "id" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AiRateLimitBucket_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AiRateLimitBucket_resetAt_idx"
  ON "AiRateLimitBucket"("resetAt");
CREATE INDEX "AiRateLimitBucket_updatedAt_idx"
  ON "AiRateLimitBucket"("updatedAt");
