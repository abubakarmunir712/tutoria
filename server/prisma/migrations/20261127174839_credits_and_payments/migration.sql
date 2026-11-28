-- CreateEnum
CREATE TYPE "AiModelKind" AS ENUM ('CHAT', 'TRANSCRIBE', 'SPEECH');

-- CreateEnum
CREATE TYPE "CreditEntryType" AS ENUM ('SIGNUP_BONUS', 'PURCHASE', 'USAGE', 'ADJUSTMENT', 'REFUND');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED');

-- AlterTable
ALTER TABLE "UsageLog" ADD COLUMN     "breakdown" JSONB,
ADD COLUMN     "cachedTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "credits" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "estimated" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "inputTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "model" TEXT,
ADD COLUMN     "outputTokens" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "creditBalance" DECIMAL(18,6) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "AiModel" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "kind" "AiModelKind" NOT NULL DEFAULT 'CHAT',
    "inputPerM" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "outputPerM" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cachedPerM" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiModel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreditLedger" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "CreditEntryType" NOT NULL,
    "credits" DECIMAL(18,6) NOT NULL,
    "balanceAfter" DECIMAL(18,6) NOT NULL,
    "usageLogId" TEXT,
    "paymentId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditLedger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CreditPack" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "usd" DOUBLE PRECISION NOT NULL,
    "bonusPercent" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CreditPack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "packName" TEXT NOT NULL,
    "usd" DOUBLE PRECISION NOT NULL,
    "credits" DECIMAL(18,6) NOT NULL,
    "amountMinor" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'GHS',
    "usdToGhs" DOUBLE PRECISION NOT NULL,
    "transactionId" TEXT NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "checkoutUrl" TEXT,
    "providerCode" TEXT,
    "providerReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiModel_model_key" ON "AiModel"("model");

-- CreateIndex
CREATE UNIQUE INDEX "CreditLedger_usageLogId_key" ON "CreditLedger"("usageLogId");

-- CreateIndex
CREATE UNIQUE INDEX "CreditLedger_paymentId_key" ON "CreditLedger"("paymentId");

-- CreateIndex
CREATE INDEX "CreditLedger_userId_createdAt_idx" ON "CreditLedger"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_transactionId_key" ON "Payment"("transactionId");

-- CreateIndex
CREATE INDEX "Payment_userId_createdAt_idx" ON "Payment"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Payment_status_createdAt_idx" ON "Payment"("status", "createdAt");

-- CreateIndex
CREATE INDEX "UsageLog_userId_createdAt_idx" ON "UsageLog"("userId", "createdAt");

-- AddForeignKey
ALTER TABLE "UsageLog" ADD CONSTRAINT "UsageLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditLedger" ADD CONSTRAINT "CreditLedger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditLedger" ADD CONSTRAINT "CreditLedger_usageLogId_fkey" FOREIGN KEY ("usageLogId") REFERENCES "UsageLog"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CreditLedger" ADD CONSTRAINT "CreditLedger_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bill past usage to the account that made it.
UPDATE "UsageLog" u SET "userId" = s."userId" FROM "Student" s WHERE u."studentId" = s."id";

-- Starting prices. These are best guesses from the providers' published rates and are flagged
-- for review: confirm each one on the admin Pricing page. Unknown models are added automatically.
INSERT INTO "AiModel" ("id","provider","model","label","kind","inputPerM","outputPerM","cachedPerM","needsReview","updatedAt") VALUES
 (gen_random_uuid(),'openai','gpt-4.1-mini','GPT-4.1 mini','CHAT',0.40,1.60,0.10,true,now()),
 (gen_random_uuid(),'openai','gpt-4o-mini-transcribe','GPT-4o mini Transcribe','TRANSCRIBE',3.00,5.00,0,true,now()),
 (gen_random_uuid(),'openai','gpt-4o-mini-tts','GPT-4o mini TTS','SPEECH',0.60,12.00,0,true,now()),
 (gen_random_uuid(),'gemini','gemini-2.5-flash','Gemini 2.5 Flash','CHAT',0.30,2.50,0.075,true,now());

-- Credit packs: $1 = 100 credits by default (see the creditsPerUsd setting).
INSERT INTO "CreditPack" ("id","name","usd","bonusPercent","sortOrder","updatedAt") VALUES
 (gen_random_uuid(),'Starter',1,0,1,now()),
 (gen_random_uuid(),'Popular',5,10,2,now()),
 (gen_random_uuid(),'Best value',10,20,3,now());
