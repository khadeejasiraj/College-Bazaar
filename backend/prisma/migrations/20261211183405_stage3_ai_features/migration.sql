-- CreateEnum
CREATE TYPE "InteractionType" AS ENUM ('VIEW', 'SEARCH_CLICK', 'PURCHASE_REQUEST', 'EXCHANGE_REQUEST', 'DONATION_REQUEST');

-- CreateTable
CREATE TABLE "PricePrediction" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "productId" UUID,
    "originalPrice" DECIMAL(10,2) NOT NULL,
    "productAgeMonths" INTEGER NOT NULL,
    "condition" "ProductCondition" NOT NULL,
    "categoryId" INTEGER NOT NULL,
    "categoryName" VARCHAR(100) NOT NULL,
    "predictedPrice" DECIMAL(10,2) NOT NULL,
    "rawPrediction" DECIMAL(12,2),
    "modelVersion" VARCHAR(50) NOT NULL,
    "suggestionUsed" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PricePrediction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductInteraction" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "interactionType" "InteractionType" NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductInteraction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchActivity" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "query" VARCHAR(100) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiModelVersion" (
    "modelVersion" VARCHAR(50) NOT NULL,
    "algorithm" VARCHAR(120) NOT NULL,
    "datasetVersion" VARCHAR(50) NOT NULL,
    "datasetType" VARCHAR(50) NOT NULL,
    "trainedAt" TIMESTAMP(3),
    "metrics" JSONB NOT NULL,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiModelVersion_pkey" PRIMARY KEY ("modelVersion")
);

-- CreateIndex
CREATE INDEX "PricePrediction_userId_createdAt_idx" ON "PricePrediction"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "PricePrediction_productId_idx" ON "PricePrediction"("productId");

-- CreateIndex
CREATE INDEX "PricePrediction_modelVersion_idx" ON "PricePrediction"("modelVersion");

-- CreateIndex
CREATE INDEX "ProductInteraction_userId_lastAt_idx" ON "ProductInteraction"("userId", "lastAt");

-- CreateIndex
CREATE INDEX "ProductInteraction_productId_interactionType_lastAt_idx" ON "ProductInteraction"("productId", "interactionType", "lastAt");

-- CreateIndex
CREATE UNIQUE INDEX "ProductInteraction_userId_productId_interactionType_key" ON "ProductInteraction"("userId", "productId", "interactionType");

-- CreateIndex
CREATE INDEX "SearchActivity_userId_lastAt_idx" ON "SearchActivity"("userId", "lastAt");

-- CreateIndex
CREATE UNIQUE INDEX "SearchActivity_userId_query_key" ON "SearchActivity"("userId", "query");

-- AddForeignKey
ALTER TABLE "PricePrediction" ADD CONSTRAINT "PricePrediction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PricePrediction" ADD CONSTRAINT "PricePrediction_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductInteraction" ADD CONSTRAINT "ProductInteraction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductInteraction" ADD CONSTRAINT "ProductInteraction_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SearchActivity" ADD CONSTRAINT "SearchActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
