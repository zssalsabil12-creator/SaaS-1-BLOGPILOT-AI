-- Phase 3: persistent AI growth opportunities + lifecycle audit trail.
-- Mirrors prisma/schema.prisma (models GrowthOpportunity, OpportunityAction).
-- Status fields are TEXT by project convention (cf. Article.status); allowed
-- values are enforced by the application transition map in
-- src/lib/growth/lifecycle.ts, not by the database.

-- CreateTable
CREATE TABLE "GrowthOpportunity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "siteId" TEXT,
    "key" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'medium',
    "priorityScore" INTEGER NOT NULL DEFAULT 0,
    "impact" INTEGER NOT NULL DEFAULT 0,
    "confidence" TEXT NOT NULL DEFAULT 'medium',
    "effort" TEXT NOT NULL DEFAULT 'medium',
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "source" TEXT NOT NULL DEFAULT 'system',
    "targetKind" TEXT,
    "targetId" TEXT,
    "payload" JSONB,
    "snoozedUntil" TIMESTAMP(3),
    "snoozeCount" INTEGER NOT NULL DEFAULT 0,
    "dismissReason" TEXT,
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GrowthOpportunity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OpportunityAction" (
    "id" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "result" JSONB,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OpportunityAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GrowthOpportunity_userId_key_key" ON "GrowthOpportunity"("userId", "key");

-- CreateIndex
CREATE INDEX "GrowthOpportunity_userId_status_idx" ON "GrowthOpportunity"("userId", "status");

-- CreateIndex
CREATE INDEX "GrowthOpportunity_userId_siteId_status_idx" ON "GrowthOpportunity"("userId", "siteId", "status");

-- CreateIndex
CREATE INDEX "GrowthOpportunity_userId_status_priorityScore_idx" ON "GrowthOpportunity"("userId", "status", "priorityScore");

-- CreateIndex
CREATE INDEX "GrowthOpportunity_userId_detectedAt_idx" ON "GrowthOpportunity"("userId", "detectedAt");

-- CreateIndex
CREATE INDEX "GrowthOpportunity_snoozedUntil_idx" ON "GrowthOpportunity"("snoozedUntil");

-- CreateIndex
CREATE INDEX "OpportunityAction_opportunityId_idx" ON "OpportunityAction"("opportunityId");

-- CreateIndex
CREATE INDEX "OpportunityAction_userId_createdAt_idx" ON "OpportunityAction"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "GrowthOpportunity" ADD CONSTRAINT "GrowthOpportunity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpportunityAction" ADD CONSTRAINT "OpportunityAction_opportunityId_fkey" FOREIGN KEY ("opportunityId") REFERENCES "GrowthOpportunity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OpportunityAction" ADD CONSTRAINT "OpportunityAction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
