-- Additive monthly AI budget reservations. Existing credits and usage rows are untouched.
CREATE TABLE "AiSpendBudget" (
    "id" TEXT NOT NULL,
    "budgetMicros" INTEGER NOT NULL,
    "reservedMicros" INTEGER NOT NULL DEFAULT 0,
    "spentMicros" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AiSpendBudget_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AiSpendReservation" (
    "id" TEXT NOT NULL,
    "budgetId" TEXT NOT NULL,
    "reservedMicros" INTEGER NOT NULL,
    "actualMicros" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'reserved',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),
    CONSTRAINT "AiSpendReservation_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AiSpendReservation_budgetId_status_createdAt_idx"
  ON "AiSpendReservation"("budgetId", "status", "createdAt");
