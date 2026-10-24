-- Phase 7: tracked competitors + per-keyword competitor evidence.
-- Mirrors prisma/schema.prisma (Competitor, CompetitorInsight).
-- Opportunities reuse GrowthOpportunity; no separate opportunity/history tables.

-- CreateTable
CREATE TABLE "Competitor" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "siteId" TEXT,
    "domain" TEXT NOT NULL,
    "name" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "lastAnalyzedAt" TIMESTAMP(3),
    "lastAnalysisStatus" TEXT,
    "lastAnalysisError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Competitor_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Competitor_userId_domain_key" ON "Competitor"("userId", "domain");

-- CreateIndex
CREATE INDEX "Competitor_userId_siteId_idx" ON "Competitor"("userId", "siteId");

-- CreateTable
CREATE TABLE "CompetitorInsight" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "siteId" TEXT,
    "competitorId" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "competitorUrl" TEXT,
    "position" INTEGER,
    "userPosition" DOUBLE PRECISION,
    "title" TEXT,
    "headings" JSONB,
    "wordCount" INTEGER,
    "hasFaq" BOOLEAN NOT NULL DEFAULT false,
    "hasTable" BOOLEAN NOT NULL DEFAULT false,
    "hasComparison" BOOLEAN NOT NULL DEFAULT false,
    "hasPricing" BOOLEAN NOT NULL DEFAULT false,
    "hasCta" BOOLEAN NOT NULL DEFAULT false,
    "commercialIntent" TEXT,
    "source" TEXT NOT NULL DEFAULT 'SERP_PROVIDER',
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "previousPosition" INTEGER,
    "previousCapturedAt" TIMESTAMP(3),
    "evidenceJson" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompetitorInsight_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CompetitorInsight_competitorId_keyword_key" ON "CompetitorInsight"("competitorId", "keyword");

-- CreateIndex
CREATE INDEX "CompetitorInsight_userId_competitorId_idx" ON "CompetitorInsight"("userId", "competitorId");

-- CreateIndex
CREATE INDEX "CompetitorInsight_userId_siteId_idx" ON "CompetitorInsight"("userId", "siteId");

-- AddForeignKey
ALTER TABLE "Competitor" ADD CONSTRAINT "Competitor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Competitor" ADD CONSTRAINT "Competitor_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "ConnectedSite"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitorInsight" ADD CONSTRAINT "CompetitorInsight_competitorId_fkey" FOREIGN KEY ("competitorId") REFERENCES "Competitor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompetitorInsight" ADD CONSTRAINT "CompetitorInsight_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
