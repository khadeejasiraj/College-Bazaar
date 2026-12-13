-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "ReportTargetType" AS ENUM ('PRODUCT', 'USER', 'REVIEW');

-- CreateEnum
CREATE TYPE "ReportCategory" AS ENUM ('PROHIBITED_ITEM', 'INAPPROPRIATE_CONTENT', 'FRAUD_OR_SCAM', 'SUSPICIOUS_ACTIVITY', 'HARASSMENT', 'FAKE_PROFILE', 'SPAM', 'OTHER');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ReportAction" AS ENUM ('NONE', 'PRODUCT_REMOVED', 'USER_SUSPENDED', 'REVIEW_REMOVED');

-- CreateEnum
CREATE TYPE "AdminActionType" AS ENUM ('STUDENT_APPROVED', 'STUDENT_REJECTED', 'USER_SUSPENDED', 'USER_REACTIVATED', 'USER_DEACTIVATED', 'PRODUCT_REMOVED', 'PRODUCT_RESTORED', 'REPORT_UPDATED', 'REPORT_RESOLVED', 'REPORT_REJECTED', 'REVIEW_REMOVED', 'REVIEW_RESTORED', 'DOMAIN_ADDED', 'DOMAIN_UPDATED');

-- CreateEnum
CREATE TYPE "AuditTargetType" AS ENUM ('USER', 'PRODUCT', 'REPORT', 'REVIEW', 'DOMAIN');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('VISIBLE', 'REMOVED');

-- CreateEnum
CREATE TYPE "NotificationCategory" AS ENUM ('TRANSACTION', 'CHAT', 'PRODUCT', 'REVIEW', 'RECOMMENDATION', 'ACCOUNT', 'REPORT');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('REQUEST_RECEIVED', 'EXCHANGE_OFFER_RECEIVED', 'REQUEST_ACCEPTED', 'REQUEST_REJECTED', 'REQUEST_CANCELLED', 'HANDOVER_CONFIRMED', 'TRANSACTION_COMPLETED', 'NEW_MESSAGE', 'PRODUCT_REMOVED', 'PRODUCT_RESTORED', 'NEW_LISTING_MATCH', 'REVIEW_RECEIVED', 'REPORT_UPDATE', 'ACCOUNT_SUSPENDED', 'ACCOUNT_REACTIVATED');

-- CreateEnum
CREATE TYPE "NotificationEntity" AS ENUM ('PRODUCT', 'REQUEST', 'CONVERSATION', 'REPORT', 'REVIEW', 'USER');

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "moderatedById" UUID,
ADD COLUMN     "moderationReason" VARCHAR(500),
ADD COLUMN     "removedByAdminAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "accountStatus" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "deactivatedAt" TIMESTAMP(3),
ADD COLUMN     "suspendedAt" TIMESTAMP(3),
ADD COLUMN     "suspendedById" UUID,
ADD COLUMN     "suspensionReason" VARCHAR(500);

-- CreateTable
CREATE TABLE "Report" (
    "id" UUID NOT NULL,
    "reporterId" UUID NOT NULL,
    "targetType" "ReportTargetType" NOT NULL,
    "reportedUserId" UUID,
    "productId" UUID,
    "reviewId" UUID,
    "targetKey" VARCHAR(60) NOT NULL,
    "productTitle" VARCHAR(120),
    "category" "ReportCategory" NOT NULL,
    "description" VARCHAR(1000) NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'PENDING',
    "adminNotes" TEXT,
    "resolutionDetails" VARCHAR(1000),
    "actionTaken" "ReportAction",
    "resolvedById" UUID,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuditLog" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "actionType" "AdminActionType" NOT NULL,
    "targetType" "AuditTargetType" NOT NULL,
    "targetId" VARCHAR(64) NOT NULL,
    "reason" VARCHAR(1000),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" UUID NOT NULL,
    "transactionId" UUID NOT NULL,
    "reviewerId" UUID NOT NULL,
    "revieweeId" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" VARCHAR(1000),
    "status" "ReviewStatus" NOT NULL DEFAULT 'VISIBLE',
    "removedReason" VARCHAR(500),
    "removedById" UUID,
    "removedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "category" "NotificationCategory" NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "relatedEntityType" "NotificationEntity",
    "relatedEntityId" VARCHAR(64),
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationPreference" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "transactionNotifications" BOOLEAN NOT NULL DEFAULT true,
    "chatNotifications" BOOLEAN NOT NULL DEFAULT true,
    "recommendationNotifications" BOOLEAN NOT NULL DEFAULT true,
    "reviewNotifications" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NotificationPreference_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Report_status_createdAt_idx" ON "Report"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Report_reporterId_createdAt_idx" ON "Report"("reporterId", "createdAt");

-- CreateIndex
CREATE INDEX "Report_reportedUserId_idx" ON "Report"("reportedUserId");

-- CreateIndex
CREATE INDEX "Report_productId_idx" ON "Report"("productId");

-- CreateIndex
CREATE INDEX "Report_reviewId_idx" ON "Report"("reviewId");

-- CreateIndex
CREATE INDEX "AdminAuditLog_createdAt_idx" ON "AdminAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_adminId_createdAt_idx" ON "AdminAuditLog"("adminId", "createdAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_targetType_targetId_idx" ON "AdminAuditLog"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "AdminAuditLog_actionType_createdAt_idx" ON "AdminAuditLog"("actionType", "createdAt");

-- CreateIndex
CREATE INDEX "Review_revieweeId_status_createdAt_idx" ON "Review"("revieweeId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Review_reviewerId_createdAt_idx" ON "Review"("reviewerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Review_transactionId_reviewerId_key" ON "Review"("transactionId", "reviewerId");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_idx" ON "Notification"("userId", "isRead");

-- CreateIndex
CREATE INDEX "Notification_userId_type_relatedEntityId_idx" ON "Notification"("userId", "type", "relatedEntityId");

-- CreateIndex
CREATE UNIQUE INDEX "NotificationPreference_userId_key" ON "NotificationPreference"("userId");

-- CreateIndex
CREATE INDEX "User_role_accountStatus_idx" ON "User"("role", "accountStatus");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_suspendedById_fkey" FOREIGN KEY ("suspendedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "TransactionRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_revieweeId_fkey" FOREIGN KEY ("revieweeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Review" ADD CONSTRAINT "Review_removedById_fkey" FOREIGN KEY ("removedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── Hand-written integrity rules (Stage 4) ───────────────────────────────
-- Ratings are 1–5 even if a bug bypassed the API validation.
ALTER TABLE "Review" ADD CONSTRAINT "Review_rating_range" CHECK ("rating" BETWEEN 1 AND 5);
-- You can never review yourself.
ALTER TABLE "Review" ADD CONSTRAINT "Review_not_self" CHECK ("reviewerId" <> "revieweeId");
-- A removed review always records why and when.
ALTER TABLE "Review" ADD CONSTRAINT "Review_removed_has_reason"
  CHECK ("status" = 'VISIBLE' OR ("removedReason" IS NOT NULL AND "removedAt" IS NOT NULL));

-- One OPEN report per reporter per target (stops duplicate-report spam; a new report is allowed after it is closed).
CREATE UNIQUE INDEX "Report_open_per_reporter_target"
  ON "Report" ("reporterId", "targetKey") WHERE "status" IN ('PENDING', 'UNDER_REVIEW');
-- The target column must match the target type.
ALTER TABLE "Report" ADD CONSTRAINT "Report_target_matches_type" CHECK (
  ("targetType" = 'PRODUCT' AND "targetKey" LIKE 'PRODUCT:%') OR
  ("targetType" = 'USER'    AND "targetKey" LIKE 'USER:%'    AND "reportedUserId" IS NOT NULL) OR
  ("targetType" = 'REVIEW'  AND "targetKey" LIKE 'REVIEW:%')
);
-- Closed reports always carry a resolution for the reporter.
ALTER TABLE "Report" ADD CONSTRAINT "Report_closed_has_resolution"
  CHECK ("status" IN ('PENDING', 'UNDER_REVIEW') OR ("resolutionDetails" IS NOT NULL AND "resolvedAt" IS NOT NULL));

-- Suspended/deactivated accounts always record when.
ALTER TABLE "User" ADD CONSTRAINT "User_suspension_consistent"
  CHECK ("accountStatus" = 'ACTIVE' OR "suspendedAt" IS NOT NULL);
