-- Proje / ekip arkadaşı ilanı (kart 580): yalnız kişisel ilanda (başvuru yolu iletişim talebi) olur, sözlük şirketine bağlanmaz ve
-- "Girişim/ekip adı" (organizationName) isteğe bağlıdır. Diğer türlerde kurum adı yine zorunludur.

-- 1) Hazır olma: kurum adı yalnız PROJECT türünde boş olabilir (diğer koşullar aynen).
ALTER TABLE "JobPosting" DROP CONSTRAINT "JobPosting_ready_check";
ALTER TABLE "JobPosting" ADD CONSTRAINT "JobPosting_ready_check" CHECK (
  "status" = 'DRAFT' OR (
    "title" IS NOT NULL AND ("organizationName" IS NOT NULL OR "kind" = 'PROJECT') AND "description" IS NOT NULL
    AND ("location" IS NOT NULL OR "isRemote")
    AND "applyMethod" IS NOT NULL AND ("applyMethod" <> 'URL' OR "applyUrl" IS NOT NULL)
    AND "deadlineOn" IS NOT NULL
  )
);

-- 2) PROJECT yalnız iletişim talebiyle yayımlanır (dış bağlantılı ilan proje/ekip türü olamaz) ve sözlük şirketine bağlanmaz.
ALTER TABLE "JobPosting" ADD CONSTRAINT "JobPosting_project_check" CHECK (
  "kind" <> 'PROJECT' OR (("applyMethod" IS NULL OR "applyMethod" = 'CONTACT_REQUEST') AND "companyId" IS NULL)
);
