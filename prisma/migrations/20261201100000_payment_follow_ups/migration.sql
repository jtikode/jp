-- CreateTable
CREATE TABLE IF NOT EXISTS "PaymentFollowUp" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "userRole" TEXT NOT NULL,
    "step" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "note" TEXT,
    "promisedDate" DATE,
    "amount" DECIMAL(65,30),
    "nextFollowUp" DATE,
    "balanceAtEntry" DECIMAL(65,30) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentFollowUp_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PaymentFollowUp_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PaymentFollowUp_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PaymentFollowUp_orgId_createdAt_idx" ON "PaymentFollowUp"("orgId", "createdAt");
CREATE INDEX IF NOT EXISTS "PaymentFollowUp_storeId_createdAt_idx" ON "PaymentFollowUp"("storeId", "createdAt");

-- No policies: only the app's own database connection (the table owner) may
-- read it, never Supabase's public data API.
ALTER TABLE "PaymentFollowUp" ENABLE ROW LEVEL SECURITY;
