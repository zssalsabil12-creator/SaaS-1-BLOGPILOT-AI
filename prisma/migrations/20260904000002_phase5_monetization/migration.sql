-- Phase 5: user-calibrated EPC on campaigns + verified revenue events.
-- Mirrors prisma/schema.prisma (AffiliateCampaign.epc*, RevenueEvent).

-- AlterTable
ALTER TABLE "AffiliateCampaign" ADD COLUMN "epcOverride" DOUBLE PRECISION;
ALTER TABLE "AffiliateCampaign" ADD COLUMN "epcCurrency" TEXT;
ALTER TABLE "AffiliateCampaign" ADD COLUMN "epcUpdatedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "RevenueEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "campaignId" TEXT,
    "linkId" TEXT,
    "articleId" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "currency" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "externalId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RevenueEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RevenueEvent_userId_source_externalId_key" ON "RevenueEvent"("userId", "source", "externalId");

-- CreateIndex
CREATE INDEX "RevenueEvent_userId_occurredAt_idx" ON "RevenueEvent"("userId", "occurredAt");

-- CreateIndex
CREATE INDEX "RevenueEvent_userId_campaignId_idx" ON "RevenueEvent"("userId", "campaignId");

-- CreateIndex
CREATE INDEX "RevenueEvent_userId_articleId_idx" ON "RevenueEvent"("userId", "articleId");

-- AddForeignKey
ALTER TABLE "RevenueEvent" ADD CONSTRAINT "RevenueEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueEvent" ADD CONSTRAINT "RevenueEvent_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "AffiliateCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueEvent" ADD CONSTRAINT "RevenueEvent_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "Link"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RevenueEvent" ADD CONSTRAINT "RevenueEvent_articleId_fkey" FOREIGN KEY ("articleId") REFERENCES "Article"("id") ON DELETE SET NULL ON UPDATE CASCADE;
