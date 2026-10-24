-- Phase 4: GSC historical snapshots + per-site sync status columns.
-- Mirrors prisma/schema.prisma (model GscSnapshot, ConnectedSite sync fields).

-- AlterTable: sync status lives on ConnectedSite (no separate Sync table).
ALTER TABLE "ConnectedSite" ADD COLUMN "gscLastSyncAt" TIMESTAMP(3);
ALTER TABLE "ConnectedSite" ADD COLUMN "gscLastSyncStatus" TEXT;
ALTER TABLE "ConnectedSite" ADD COLUMN "gscLastError" TEXT;
ALTER TABLE "ConnectedSite" ADD COLUMN "gscSnapshotRows" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "GscSnapshot" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "dimension" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "windowDays" INTEGER NOT NULL DEFAULT 1,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "ctr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "position" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GscSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GscSnapshot_siteId_date_dimension_key_windowDays_key" ON "GscSnapshot"("siteId", "date", "dimension", "key", "windowDays");

-- CreateIndex
CREATE INDEX "GscSnapshot_userId_siteId_dimension_date_idx" ON "GscSnapshot"("userId", "siteId", "dimension", "date");

-- CreateIndex
CREATE INDEX "GscSnapshot_siteId_dimension_key_date_idx" ON "GscSnapshot"("siteId", "dimension", "key", "date");

-- AddForeignKey
ALTER TABLE "GscSnapshot" ADD CONSTRAINT "GscSnapshot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GscSnapshot" ADD CONSTRAINT "GscSnapshot_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "ConnectedSite"("id") ON DELETE CASCADE ON UPDATE CASCADE;
