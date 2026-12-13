-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('PURCHASE', 'EXCHANGE', 'DONATION');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'COMPLETED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ProductStatus" ADD VALUE 'DONATED';
ALTER TYPE "ProductStatus" ADD VALUE 'EXCHANGED';

-- CreateTable
CREATE TABLE "TransactionRequest" (
    "id" UUID NOT NULL,
    "requestType" "TransactionType" NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
    "productId" UUID NOT NULL,
    "requesterId" UUID NOT NULL,
    "sellerId" UUID NOT NULL,
    "message" VARCHAR(500),
    "responseMessage" VARCHAR(500),
    "cancelReason" VARCHAR(300),
    "cancelledById" UUID,
    "productTitle" VARCHAR(120) NOT NULL,
    "agreedPrice" DECIMAL(10,2),
    "acceptedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TransactionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExchangeOffer" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "offeredProductId" UUID NOT NULL,
    "offeredProductTitle" VARCHAR(120) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExchangeOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransactionConfirmation" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransactionConfirmation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransactionStatusHistory" (
    "id" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "previousStatus" "RequestStatus",
    "newStatus" "RequestStatus" NOT NULL,
    "changedById" UUID,
    "note" VARCHAR(300),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransactionStatusHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TransactionRequest_sellerId_status_createdAt_idx" ON "TransactionRequest"("sellerId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "TransactionRequest_requesterId_status_createdAt_idx" ON "TransactionRequest"("requesterId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "TransactionRequest_productId_status_idx" ON "TransactionRequest"("productId", "status");

-- CreateIndex
CREATE INDEX "TransactionRequest_status_completedAt_idx" ON "TransactionRequest"("status", "completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExchangeOffer_requestId_key" ON "ExchangeOffer"("requestId");

-- CreateIndex
CREATE INDEX "ExchangeOffer_offeredProductId_idx" ON "ExchangeOffer"("offeredProductId");

-- CreateIndex
CREATE UNIQUE INDEX "TransactionConfirmation_requestId_userId_key" ON "TransactionConfirmation"("requestId", "userId");

-- CreateIndex
CREATE INDEX "TransactionStatusHistory_requestId_createdAt_idx" ON "TransactionStatusHistory"("requestId", "createdAt");

-- CreateIndex
CREATE INDEX "Product_status_sellingPrice_idx" ON "Product"("status", "sellingPrice");

-- AddForeignKey
ALTER TABLE "TransactionRequest" ADD CONSTRAINT "TransactionRequest_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionRequest" ADD CONSTRAINT "TransactionRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionRequest" ADD CONSTRAINT "TransactionRequest_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionRequest" ADD CONSTRAINT "TransactionRequest_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeOffer" ADD CONSTRAINT "ExchangeOffer_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "TransactionRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExchangeOffer" ADD CONSTRAINT "ExchangeOffer_offeredProductId_fkey" FOREIGN KEY ("offeredProductId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionConfirmation" ADD CONSTRAINT "TransactionConfirmation_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "TransactionRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionConfirmation" ADD CONSTRAINT "TransactionConfirmation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionStatusHistory" ADD CONSTRAINT "TransactionStatusHistory_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "TransactionRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransactionStatusHistory" ADD CONSTRAINT "TransactionStatusHistory_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─── Module 4 business rules enforced by PostgreSQL itself ─────────────────
-- These guard against race conditions that application checks alone cannot
-- (two requests arriving at the same instant).

-- A student can have at most ONE open (PENDING/ACCEPTED) request per product.
CREATE UNIQUE INDEX "TransactionRequest_one_open_per_requester"
  ON "TransactionRequest" ("productId", "requesterId")
  WHERE "status" IN ('PENDING', 'ACCEPTED');

-- A seller can have at most ONE accepted (agreed) request per product at a time.
CREATE UNIQUE INDEX "TransactionRequest_one_accepted_per_product"
  ON "TransactionRequest" ("productId")
  WHERE "status" = 'ACCEPTED';

-- A product can be completed in at most ONE transaction.
CREATE UNIQUE INDEX "TransactionRequest_one_completed_per_product"
  ON "TransactionRequest" ("productId")
  WHERE "status" = 'COMPLETED';

-- Nobody can request their own product.
ALTER TABLE "TransactionRequest" ADD CONSTRAINT "TransactionRequest_not_self_check" CHECK ("requesterId" <> "sellerId");
-- Price snapshot only for purchases, and never negative.
ALTER TABLE "TransactionRequest" ADD CONSTRAINT "TransactionRequest_price_check" CHECK (
  ("requestType" = 'PURCHASE' AND "agreedPrice" IS NOT NULL AND "agreedPrice" > 0) OR
  ("requestType" <> 'PURCHASE' AND "agreedPrice" IS NULL)
);
-- Timestamps must agree with the status.
ALTER TABLE "TransactionRequest" ADD CONSTRAINT "TransactionRequest_completed_check" CHECK (
  ("status" = 'COMPLETED') = ("completedAt" IS NOT NULL)
);
