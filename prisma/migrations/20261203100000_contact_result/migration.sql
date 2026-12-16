-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "ContactResult" AS ENUM ('MET_OWNER', 'OWNER_NOT_AVAILABLE', 'OWNER_BUSY', 'SHOP_CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- AlterTable: two new empty columns. Existing rows are not changed.
ALTER TABLE "Visit" ADD COLUMN IF NOT EXISTS "contactResult" "ContactResult";
ALTER TABLE "TelecallerLog" ADD COLUMN IF NOT EXISTS "contactResult" "ContactResult";
