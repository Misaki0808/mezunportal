-- CreateTable
CREATE TABLE "SavedJobPosting" (
    "userId" TEXT NOT NULL,
    "jobPostingId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedJobPosting_pkey" PRIMARY KEY ("userId","jobPostingId")
);

-- CreateIndex
CREATE INDEX "SavedJobPosting_userId_createdAt_jobPostingId_idx" ON "SavedJobPosting"("userId", "createdAt" DESC, "jobPostingId");

-- CreateIndex
CREATE INDEX "SavedJobPosting_jobPostingId_idx" ON "SavedJobPosting"("jobPostingId");

-- AddForeignKey
ALTER TABLE "SavedJobPosting" ADD CONSTRAINT "SavedJobPosting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedJobPosting" ADD CONSTRAINT "SavedJobPosting_jobPostingId_fkey" FOREIGN KEY ("jobPostingId") REFERENCES "JobPosting"("id") ON DELETE CASCADE ON UPDATE CASCADE;
