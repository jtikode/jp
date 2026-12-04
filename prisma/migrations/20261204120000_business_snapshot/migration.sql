CREATE TABLE IF NOT EXISTS "BusinessSnapshot" (
    "orgId" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BusinessSnapshot_pkey" PRIMARY KEY ("orgId")
);
-- Only the app's own database connection may read this table.
ALTER TABLE "BusinessSnapshot" ENABLE ROW LEVEL SECURITY;
