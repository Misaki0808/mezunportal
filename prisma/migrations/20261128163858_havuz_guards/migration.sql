-- Eski SSS arşivi kimlikle yeniden ilişkilendirilemez; yeni içerik en az 15 dakika bekler.
ALTER TABLE "HavuzQuestion" ADD CONSTRAINT "HavuzQuestion_archive_identity_check"
  CHECK (NOT "isArchive" OR ("authorId" IS NULL AND "authorRole" IS NULL));
ALTER TABLE "HavuzAnswer" ADD CONSTRAINT "HavuzAnswer_archive_identity_check"
  CHECK (NOT "isArchive" OR ("authorId" IS NULL AND "authorRole" IS NULL));
ALTER TABLE "HavuzQuestion" ADD CONSTRAINT "HavuzQuestion_visibility_check"
  CHECK (("isArchive" OR "visibleAt" >= "createdAt" + interval '15 minutes') AND ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL));
ALTER TABLE "HavuzAnswer" ADD CONSTRAINT "HavuzAnswer_visibility_check"
  CHECK (("isArchive" OR "visibleAt" >= "createdAt" + interval '15 minutes') AND ("status" <> 'PUBLISHED' OR "publishedAt" IS NOT NULL));
