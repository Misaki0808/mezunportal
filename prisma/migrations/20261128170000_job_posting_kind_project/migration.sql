-- Yeni ilan türü: "Proje / ekip arkadaşı" (kart 580). Yeni enum değeri aynı işlemde kullanılamaz;
-- değeri kullanan CHECK kuralları bir sonraki migration'dadır (20261128170100_job_posting_project_rules).
-- AlterEnum
ALTER TYPE "JobPostingKind" ADD VALUE 'PROJECT';
