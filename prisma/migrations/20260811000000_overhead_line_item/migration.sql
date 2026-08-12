-- AlterTable
ALTER TABLE "company_settings" ADD COLUMN     "overheadLabel" TEXT NOT NULL DEFAULT 'Workshop & project management';

-- AlterTable
ALTER TABLE "quote_revisions" ADD COLUMN     "overheadLabel" TEXT NOT NULL DEFAULT 'Workshop & project management';

