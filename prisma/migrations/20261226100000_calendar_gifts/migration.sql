CREATE TABLE "CalendarGift" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "spare" BOOLEAN NOT NULL DEFAULT false,
    "givenAt" TIMESTAMP(3),
    "givenById" TEXT,
    "givenByName" TEXT,
    "oldPhone" TEXT,
    CONSTRAINT "CalendarGift_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CalendarGift_storeId_key" ON "CalendarGift"("storeId");
CREATE INDEX "CalendarGift_orgId_idx" ON "CalendarGift"("orgId");

ALTER TABLE "CalendarGift" ADD CONSTRAINT "CalendarGift_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CalendarGift" ADD CONSTRAINT "CalendarGift_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only the app's own database login may read this table.
ALTER TABLE "CalendarGift" ENABLE ROW LEVEL SECURITY;
