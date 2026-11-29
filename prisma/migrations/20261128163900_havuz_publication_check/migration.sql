-- Yayın anı bekleme bitişinden önce olamaz; arşivde iki an aynıdır.
ALTER TABLE "HavuzQuestion" ADD CONSTRAINT "HavuzQuestion_publication_time_check" CHECK ("publishedAt" IS NULL OR "publishedAt" >= "visibleAt");
ALTER TABLE "HavuzAnswer" ADD CONSTRAINT "HavuzAnswer_publication_time_check" CHECK ("publishedAt" IS NULL OR "publishedAt" >= "visibleAt");
