-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "QuoteStatus" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "passwordHash" TEXT NOT NULL,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_settings" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "companyName" TEXT NOT NULL DEFAULT '',
    "addressLine" TEXT NOT NULL DEFAULT '',
    "city" TEXT NOT NULL DEFAULT '',
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "gstin" TEXT NOT NULL DEFAULT '',
    "website" TEXT NOT NULL DEFAULT '',
    "logoDataUrl" TEXT,
    "quotePrefix" TEXT NOT NULL DEFAULT 'QT',
    "defaultMargin" DECIMAL(6,2) NOT NULL DEFAULT 25,
    "defaultGstPct" DECIMAL(5,2) NOT NULL DEFAULT 18,
    "defaultValidity" INTEGER NOT NULL DEFAULT 15,
    "defaultTerms" TEXT NOT NULL DEFAULT '',
    "overheadDivisor" DECIMAL(6,2) NOT NULL DEFAULT 30,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sections" (
    "id" TEXT NOT NULL,
    "num" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unitDefault" TEXT NOT NULL DEFAULT 'pc',
    "custom" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "section_columns" (
    "id" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "section_columns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_items" (
    "id" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "rate" DECIMAL(14,2) NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "catalog_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_attrs" (
    "itemId" TEXT NOT NULL,
    "columnId" TEXT NOT NULL,
    "value" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "item_attrs_pkey" PRIMARY KEY ("itemId","columnId")
);

-- CreateTable
CREATE TABLE "item_extras" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "value" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "item_extras_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_history" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "oldRate" DECIMAL(14,2) NOT NULL,
    "newRate" DECIMAL(14,2) NOT NULL,
    "changedBy" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rate_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "overhead_expenses" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "overhead_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotes" (
    "id" TEXT NOT NULL,
    "qno" TEXT,
    "status" "QuoteStatus" NOT NULL DEFAULT 'DRAFT',
    "projectType" TEXT NOT NULL DEFAULT 'Other',
    "site" TEXT NOT NULL DEFAULT '',
    "issuedOn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clientId" TEXT,
    "currentRevisionId" TEXT,
    "acceptedRevisionId" TEXT,
    "sentAt" TIMESTAMP(3),
    "decidedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_revisions" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "lockedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "projectDays" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "overheadOn" BOOLEAN NOT NULL DEFAULT true,
    "marginPct" DECIMAL(6,2) NOT NULL DEFAULT 25,
    "discountPct" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "gstOn" BOOLEAN NOT NULL DEFAULT true,
    "gstPct" DECIMAL(5,2) NOT NULL DEFAULT 18,
    "terms" TEXT NOT NULL DEFAULT '',
    "validUntil" TIMESTAMP(3),
    "overheadMonthly" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "overheadDivisor" DECIMAL(6,2) NOT NULL DEFAULT 30,
    "overheadPerDay" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "materialsCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "overheadCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "cogs" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "marginAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "discountAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "taxableAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "gstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "netMargin" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quote_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_units" (
    "id" TEXT NOT NULL,
    "revisionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'Other',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "quote_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_lines" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "catalogItemId" TEXT,
    "sectionLabel" TEXT NOT NULL DEFAULT '',
    "name" TEXT NOT NULL,
    "attrsText" TEXT NOT NULL DEFAULT '',
    "note" TEXT NOT NULL DEFAULT '',
    "uom" TEXT NOT NULL DEFAULT 'pc',
    "widthFt" DECIMAL(10,3),
    "heightFt" DECIMAL(10,3),
    "nos" DECIMAL(10,2),
    "qty" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "rate" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "quote_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "counters" (
    "scope" TEXT NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "counters_pkey" PRIMARY KEY ("scope")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sections_num_key" ON "sections"("num");

-- CreateIndex
CREATE INDEX "sections_archivedAt_sortOrder_idx" ON "sections"("archivedAt", "sortOrder");

-- CreateIndex
CREATE INDEX "section_columns_sectionId_sortOrder_idx" ON "section_columns"("sectionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "section_columns_sectionId_label_key" ON "section_columns"("sectionId", "label");

-- CreateIndex
CREATE INDEX "catalog_items_sectionId_archivedAt_sortOrder_idx" ON "catalog_items"("sectionId", "archivedAt", "sortOrder");

-- CreateIndex
CREATE INDEX "item_extras_itemId_sortOrder_idx" ON "item_extras"("itemId", "sortOrder");

-- CreateIndex
CREATE INDEX "rate_history_itemId_changedAt_idx" ON "rate_history"("itemId", "changedAt");

-- CreateIndex
CREATE INDEX "rate_history_changedAt_idx" ON "rate_history"("changedAt");

-- CreateIndex
CREATE INDEX "clients_archivedAt_name_idx" ON "clients"("archivedAt", "name");

-- CreateIndex
CREATE UNIQUE INDEX "quotes_qno_key" ON "quotes"("qno");

-- CreateIndex
CREATE UNIQUE INDEX "quotes_currentRevisionId_key" ON "quotes"("currentRevisionId");

-- CreateIndex
CREATE INDEX "quotes_status_issuedOn_idx" ON "quotes"("status", "issuedOn");

-- CreateIndex
CREATE INDEX "quotes_clientId_idx" ON "quotes"("clientId");

-- CreateIndex
CREATE INDEX "quotes_archivedAt_updatedAt_idx" ON "quotes"("archivedAt", "updatedAt");

-- CreateIndex
CREATE INDEX "quote_revisions_quoteId_version_idx" ON "quote_revisions"("quoteId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "quote_revisions_quoteId_version_key" ON "quote_revisions"("quoteId", "version");

-- CreateIndex
CREATE INDEX "quote_units_revisionId_sortOrder_idx" ON "quote_units"("revisionId", "sortOrder");

-- CreateIndex
CREATE INDEX "quote_lines_unitId_sortOrder_idx" ON "quote_lines"("unitId", "sortOrder");

-- AddForeignKey
ALTER TABLE "section_columns" ADD CONSTRAINT "section_columns_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog_items" ADD CONSTRAINT "catalog_items_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_attrs" ADD CONSTRAINT "item_attrs_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "catalog_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_attrs" ADD CONSTRAINT "item_attrs_columnId_fkey" FOREIGN KEY ("columnId") REFERENCES "section_columns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_extras" ADD CONSTRAINT "item_extras_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "catalog_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rate_history" ADD CONSTRAINT "rate_history_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "catalog_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_revisions" ADD CONSTRAINT "quote_revisions_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "quotes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_units" ADD CONSTRAINT "quote_units_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "quote_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "quote_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

