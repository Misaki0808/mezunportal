-- AlterEnum
ALTER TYPE "ConsentDocument" ADD VALUE 'JOB_SEEKER_COMPANY_VISIBILITY';

-- AlterTable
ALTER TABLE "ContactRequest" ADD COLUMN     "requesterCompanyId" TEXT;

-- AlterTable
ALTER TABLE "JobPosting" ADD COLUMN     "companyAccountId" TEXT;

-- CreateIndex
CREATE INDEX "ContactRequest_requesterCompanyId_idx" ON "ContactRequest"("requesterCompanyId");

-- CreateIndex
CREATE INDEX "JobPosting_companyAccountId_idx" ON "JobPosting"("companyAccountId");

-- AddForeignKey
ALTER TABLE "ContactRequest" ADD CONSTRAINT "ContactRequest_requesterCompanyId_fkey" FOREIGN KEY ("requesterCompanyId") REFERENCES "CompanyAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JobPosting" ADD CONSTRAINT "JobPosting_companyAccountId_fkey" FOREIGN KEY ("companyAccountId") REFERENCES "CompanyAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Firma ilanı yalnız kendi kurumuna bağlı dış başvuru olabilir. NULL, üye ilanını temsil eder.
ALTER TABLE "JobPosting" ADD CONSTRAINT "JobPosting_company_external_check" CHECK (
  "companyAccountId" IS NULL OR (
    "companyId" IS NOT NULL AND "applyMethod" IS NOT NULL AND "applyMethod" = 'URL'
    AND "kind" IN ('INTERNSHIP', 'JOB')
  )
);

CREATE FUNCTION check_company_posting_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."companyAccountId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "CompanyAccount" a WHERE a."id" = NEW."companyAccountId"
      AND a."userId" = NEW."authorId" AND a."companyId" = NEW."companyId"
      AND a."departmentId" = NEW."departmentIdAtWrite" FOR SHARE
  ) THEN
    RAISE EXCEPTION 'company posting owner mismatch' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER company_posting_owner BEFORE INSERT OR UPDATE OF "companyAccountId", "authorId", "companyId", "departmentIdAtWrite" ON "JobPosting"
  FOR EACH ROW EXECUTE FUNCTION check_company_posting_owner();

CREATE FUNCTION check_company_contact_owner() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."requesterCompanyId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "CompanyAccount" a WHERE a."id" = NEW."requesterCompanyId"
      AND a."userId" = NEW."requesterId" FOR SHARE
  ) THEN
    RAISE EXCEPTION 'company contact owner mismatch' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER company_contact_owner BEFORE INSERT OR UPDATE OF "requesterCompanyId", "requesterId" ON "ContactRequest"
  FOR EACH ROW EXECUTE FUNCTION check_company_contact_owner();
