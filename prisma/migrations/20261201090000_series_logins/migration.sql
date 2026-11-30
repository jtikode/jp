-- CreateTable
CREATE TABLE IF NOT EXISTS "SeriesLogin" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "series" TEXT[],
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" TIMESTAMP(3),

    CONSTRAINT "SeriesLogin_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "SeriesLogin_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SeriesLogin_orgId_username_key" ON "SeriesLogin"("orgId", "username");

-- No policies: only the app's own database connection (the table owner) may
-- read it, never Supabase's public data API.
ALTER TABLE "SeriesLogin" ENABLE ROW LEVEL SECURITY;
