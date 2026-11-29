-- AlterTable
ALTER TABLE "Department" ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- SQL CHECK ifadelerinde NULL sonucu da kabul edilir; ret gerekçesi açıkça zorunludur.
ALTER TABLE "CompanyAccount" DROP CONSTRAINT "CompanyAccount_decision_check";
ALTER TABLE "CompanyAccount" ADD CONSTRAINT "CompanyAccount_decision_check" CHECK (
  ("status" = 'PENDING' AND "reviewedById" IS NULL AND "reviewedAt" IS NULL AND "rejectReason" IS NULL)
  OR ("status" = 'VERIFIED' AND "reviewedById" IS NOT NULL AND "reviewedAt" IS NOT NULL AND "rejectReason" IS NULL)
  OR ("status" = 'REJECTED' AND "reviewedById" IS NOT NULL AND "reviewedAt" IS NOT NULL AND "rejectReason" IS NOT NULL AND length(trim("rejectReason")) >= 3)
);

-- Her iki yazım yolu aynı kullanıcı satırını kilitler. Böylece eşzamanlı başvuru
-- ve üyelik işlemleri birlikte başarılı olup firma hesabını üyeye dönüştüremez.
CREATE FUNCTION check_company_account_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "User" WHERE "id" = NEW."userId" FOR UPDATE;
  IF EXISTS (SELECT 1 FROM "Membership" WHERE "userId" = NEW."userId" AND "endedAt" IS NULL) THEN
    RAISE EXCEPTION 'company account cannot have an active membership' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER company_account_no_membership BEFORE INSERT OR UPDATE OF "userId" ON "CompanyAccount"
  FOR EACH ROW EXECUTE FUNCTION check_company_account_membership();

CREATE FUNCTION check_membership_company_account() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."endedAt" IS NULL THEN
    PERFORM 1 FROM "User" WHERE "id" = NEW."userId" FOR UPDATE;
    IF EXISTS (SELECT 1 FROM "CompanyAccount" WHERE "userId" = NEW."userId") THEN
      RAISE EXCEPTION 'company account cannot have an active membership' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER membership_no_company_account BEFORE INSERT OR UPDATE OF "userId", "endedAt" ON "Membership"
  FOR EACH ROW EXECUTE FUNCTION check_membership_company_account();
