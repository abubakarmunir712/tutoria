-- AlterEnum
ALTER TYPE "CreditEntryType" ADD VALUE 'REDEMPTION';

-- CreateTable
CREATE TABLE "RedeemCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "credits" DECIMAL(18,6) NOT NULL,
    "maxUses" INTEGER NOT NULL DEFAULT 1,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "batch" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RedeemCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RedeemCodeUse" (
    "id" TEXT NOT NULL,
    "codeId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "credits" DECIMAL(18,6) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RedeemCodeUse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RedeemCode_code_key" ON "RedeemCode"("code");

-- CreateIndex
CREATE INDEX "RedeemCode_batch_idx" ON "RedeemCode"("batch");

-- CreateIndex
CREATE INDEX "RedeemCode_createdAt_idx" ON "RedeemCode"("createdAt");

-- CreateIndex
CREATE INDEX "RedeemCodeUse_userId_idx" ON "RedeemCodeUse"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "RedeemCodeUse_codeId_userId_key" ON "RedeemCodeUse"("codeId", "userId");

-- AddForeignKey
ALTER TABLE "RedeemCodeUse" ADD CONSTRAINT "RedeemCodeUse_codeId_fkey" FOREIGN KEY ("codeId") REFERENCES "RedeemCode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RedeemCodeUse" ADD CONSTRAINT "RedeemCodeUse_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
