-- CreateEnum
CREATE TYPE "HavuzCategory" AS ENUM ('CAMPUS', 'COURSES', 'CAREER', 'OTHER');

-- CreateEnum
CREATE TYPE "HavuzStatus" AS ENUM ('WAITING', 'REVIEW', 'PUBLISHED', 'REJECTED', 'DELETED');

-- CreateEnum
CREATE TYPE "HavuzReportTarget" AS ENUM ('QUESTION', 'ANSWER');

-- CreateTable
CREATE TABLE "HavuzQuestion" (
    "id" TEXT NOT NULL,
    "authorId" TEXT,
    "departmentIdAtWrite" TEXT NOT NULL,
    "authorRole" "MembershipRole",
    "text" TEXT NOT NULL,
    "category" "HavuzCategory" NOT NULL DEFAULT 'OTHER',
    "status" "HavuzStatus" NOT NULL DEFAULT 'WAITING',
    "visibleAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "isArchive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "searchVector" tsvector GENERATED ALWAYS AS (setweight(to_tsvector('turkish', "tr_lower"("text")), 'A') || setweight(to_tsvector('simple', "tr_ascii"("text")), 'A')) STORED,
    "searchKeys" TEXT GENERATED ALWAYS AS ("tr_ascii"("text")) STORED,

    CONSTRAINT "HavuzQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HavuzAnswer" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "authorId" TEXT,
    "departmentIdAtWrite" TEXT NOT NULL,
    "authorRole" "MembershipRole",
    "text" TEXT NOT NULL,
    "status" "HavuzStatus" NOT NULL DEFAULT 'WAITING',
    "visibleAt" TIMESTAMP(3) NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "isArchive" BOOLEAN NOT NULL DEFAULT false,
    "isSelected" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HavuzAnswer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HavuzInterest" (
    "questionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "HavuzInterest_pkey" PRIMARY KEY ("questionId","userId")
);

-- CreateTable
CREATE TABLE "HavuzLike" (
    "answerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "HavuzLike_pkey" PRIMARY KEY ("answerId","userId")
);

-- CreateTable
CREATE TABLE "HavuzReport" (
    "id" TEXT NOT NULL,
    "targetType" "HavuzReportTarget" NOT NULL,
    "questionId" TEXT,
    "answerId" TEXT,
    "reporterId" TEXT,
    "reason" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "HavuzReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HavuzQuestion_departmentIdAtWrite_status_visibleAt_idx" ON "HavuzQuestion"("departmentIdAtWrite", "status", "visibleAt");

-- CreateIndex
CREATE INDEX "HavuzQuestion_authorId_createdAt_idx" ON "HavuzQuestion"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "HavuzQuestion_searchVector_idx" ON "HavuzQuestion" USING GIN ("searchVector");

-- CreateIndex
CREATE INDEX "HavuzQuestion_searchKeys_trgm" ON "HavuzQuestion" USING GIN ("searchKeys" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "HavuzAnswer_questionId_status_visibleAt_idx" ON "HavuzAnswer"("questionId", "status", "visibleAt");

-- CreateIndex
CREATE INDEX "HavuzAnswer_departmentIdAtWrite_status_idx" ON "HavuzAnswer"("departmentIdAtWrite", "status");

-- CreateIndex
CREATE INDEX "HavuzAnswer_authorId_createdAt_idx" ON "HavuzAnswer"("authorId", "createdAt");

-- CreateIndex
CREATE INDEX "HavuzReport_status_createdAt_idx" ON "HavuzReport"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "HavuzQuestion" ADD CONSTRAINT "HavuzQuestion_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzQuestion" ADD CONSTRAINT "HavuzQuestion_departmentIdAtWrite_fkey" FOREIGN KEY ("departmentIdAtWrite") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzAnswer" ADD CONSTRAINT "HavuzAnswer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "HavuzQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzAnswer" ADD CONSTRAINT "HavuzAnswer_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzAnswer" ADD CONSTRAINT "HavuzAnswer_departmentIdAtWrite_fkey" FOREIGN KEY ("departmentIdAtWrite") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzInterest" ADD CONSTRAINT "HavuzInterest_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "HavuzQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzInterest" ADD CONSTRAINT "HavuzInterest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzLike" ADD CONSTRAINT "HavuzLike_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "HavuzAnswer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzLike" ADD CONSTRAINT "HavuzLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzReport" ADD CONSTRAINT "HavuzReport_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "HavuzQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzReport" ADD CONSTRAINT "HavuzReport_answerId_fkey" FOREIGN KEY ("answerId") REFERENCES "HavuzAnswer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HavuzReport" ADD CONSTRAINT "HavuzReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Tek seçili cevap ve hedef şekli veritabanında da korunur.
CREATE UNIQUE INDEX "HavuzAnswer_one_selected" ON "HavuzAnswer"("questionId") WHERE "isSelected";
ALTER TABLE "HavuzReport" ADD CONSTRAINT "HavuzReport_target_check" CHECK (
  ("targetType" = 'QUESTION' AND "questionId" IS NOT NULL AND "answerId" IS NULL) OR
  ("targetType" = 'ANSWER' AND "answerId" IS NOT NULL AND "questionId" IS NULL)
);

-- Yalnız yayımlanmış SSS taşınır: yazar ve yanıtçı kimlikleri hiçbir zaman kopyalanmaz.
-- Soru kimliği FaqItem ile aynıdır; eski /sss/<id> bağlantısı korunabilir.
INSERT INTO "HavuzQuestion" ("id", "departmentIdAtWrite", "text", "category", "status", "visibleAt", "publishedAt", "isArchive", "createdAt", "updatedAt")
SELECT "id", "departmentIdAtWrite", "question", 'OTHER', 'PUBLISHED', "publishedAt", "publishedAt", true, "publishedAt", "publishedAt" FROM "FaqItem";
INSERT INTO "HavuzAnswer" ("id", "questionId", "departmentIdAtWrite", "text", "status", "visibleAt", "publishedAt", "isArchive", "isSelected", "createdAt", "updatedAt")
SELECT "id", "id", "departmentIdAtWrite", "answer", 'PUBLISHED', "publishedAt", "publishedAt", true, true, "publishedAt", "publishedAt" FROM "FaqItem";
