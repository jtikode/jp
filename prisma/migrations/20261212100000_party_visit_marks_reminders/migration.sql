-- CreateTable
CREATE TABLE IF NOT EXISTS "PartyVisitMark" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "routeId" TEXT,
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "accuracy" DOUBLE PRECISION,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartyVisitMark_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PartyVisitMark_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PartyVisitMark_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "PartyReminder" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userName" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "handler" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    "note" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "doneAt" TIMESTAMP(3),
    "doneByName" TEXT,
    "doneNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PartyReminder_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PartyReminder_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PartyReminder_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "PartyVisitMark_orgId_createdAt_idx" ON "PartyVisitMark"("orgId", "createdAt");
CREATE INDEX IF NOT EXISTS "PartyVisitMark_userId_createdAt_idx" ON "PartyVisitMark"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "PartyVisitMark_storeId_createdAt_idx" ON "PartyVisitMark"("storeId", "createdAt");
CREATE INDEX IF NOT EXISTS "PartyReminder_orgId_status_dueDate_idx" ON "PartyReminder"("orgId", "status", "dueDate");
CREATE INDEX IF NOT EXISTS "PartyReminder_userId_status_idx" ON "PartyReminder"("userId", "status");
CREATE INDEX IF NOT EXISTS "PartyReminder_storeId_idx" ON "PartyReminder"("storeId");

-- No policies: only the app's own database connection (the table owner) may
-- read these, never Supabase's public data API.
ALTER TABLE "PartyVisitMark" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PartyReminder" ENABLE ROW LEVEL SECURITY;
