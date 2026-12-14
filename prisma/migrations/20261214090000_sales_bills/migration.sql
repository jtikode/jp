CREATE TABLE "SalesBill" (
    "id" TEXT NOT NULL,
    "orgId" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "billNo" TEXT NOT NULL,
    "billDate" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SalesBill_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SalesBill_storeId_billNo_key" ON "SalesBill"("storeId", "billNo");
CREATE INDEX "SalesBill_orgId_billDate_idx" ON "SalesBill"("orgId", "billDate");

ALTER TABLE "SalesBill" ADD CONSTRAINT "SalesBill_orgId_fkey" FOREIGN KEY ("orgId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SalesBill" ADD CONSTRAINT "SalesBill_storeId_fkey" FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only the app's own database login may read this table.
ALTER TABLE "SalesBill" ENABLE ROW LEVEL SECURITY;
