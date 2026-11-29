-- CreateEnum
CREATE TYPE "CompanyAccountStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED');

-- AlterTable
ALTER TABLE "MentorProfile" ADD COLUMN     "companyRankingVisible" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "CompanyAccount" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "contactTitle" TEXT NOT NULL,
    "status" "CompanyAccountStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompanyAccount_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CompanyAccount_userId_key" ON "CompanyAccount"("userId");

-- CreateIndex
CREATE INDEX "CompanyAccount_departmentId_status_createdAt_idx" ON "CompanyAccount"("departmentId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "CompanyAccount" ADD CONSTRAINT "CompanyAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyAccount" ADD CONSTRAINT "CompanyAccount_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyAccount" ADD CONSTRAINT "CompanyAccount_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompanyAccount" ADD CONSTRAINT "CompanyAccount_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Başvuru durumu ile karar kanıtı tutarlı olmalı; onaylanan hesapta ret gerekçesi yoktur.
ALTER TABLE "CompanyAccount" ADD CONSTRAINT "CompanyAccount_decision_check" CHECK (
  ("status" = 'PENDING' AND "reviewedById" IS NULL AND "reviewedAt" IS NULL AND "rejectReason" IS NULL)
  OR ("status" = 'VERIFIED' AND "reviewedById" IS NOT NULL AND "reviewedAt" IS NOT NULL AND "rejectReason" IS NULL)
  OR ("status" = 'REJECTED' AND "reviewedById" IS NOT NULL AND "reviewedAt" IS NOT NULL AND length(trim("rejectReason")) >= 3)
);
ALTER TABLE "CompanyAccount" ADD CONSTRAINT "CompanyAccount_title_check" CHECK (length(trim("contactTitle")) BETWEEN 2 AND 120);
