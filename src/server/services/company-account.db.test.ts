import { afterAll, expect, it } from 'vitest';
import { createTestPrisma } from '@/test/db';
import { createTestAuth } from '@/test/auth';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import { isCodedError } from '@/lib/errors';
import {
  applyForCompany,
  decideCompanyApplication,
  listCompanyApplications,
} from './company-account';
import { companyMentorRanking } from './company-mentors';
import { deleteAccount } from './accountDeletion';
import { buildDataExport } from './dataExport';
import { companyExperiences } from './company-experiences';
import { companyHavuzQuestion, companyHavuzQuestions, reportCompanyHavuz } from './company-havuz';
import { declareMembership } from './auth-flow';
import { loadActor } from '../permissions/actor';

const db = createTestPrisma();
afterAll(() => db.$disconnect());
const errorCode = async (p: Promise<unknown>) => {
  const result = await p.catch((error: unknown) => error);
  return isCodedError(result) ? result.code : null;
};

it('firma üye olmadan başvurur; kapsam dışı yönetici reddedilir, onay kararı işlem kaydına yazılır', async () => {
  const institution = await createInstitution(db);
  const email = `yetkili-${crypto.randomUUID()}@ornek-firma.com`;
  const user = await createUser(db, { email });
  const admin = await createUser(db);
  const foreignAdmin = await createUser(db);
  await grantRequiredConsents(db, user);
  for (const [adminId, departmentId] of [
    [admin, institution.deptA1],
    [foreignAdmin, institution.deptB1],
  ] as const) {
    await addMembership(db, { userId: adminId, departmentId, role: 'ACADEMIC' });
    await addGrant(db, { userId: adminId, scope: 'DEPARTMENT', departmentId });
    await grantRequiredConsents(db, adminId);
  }
  const application = await applyForCompany(db, user, {
    departmentId: institution.deptA1,
    companyName: 'Örnek Firma AŞ',
    contactTitle: 'İnsan kaynakları',
  });
  expect(application.status).toBe('PENDING');
  const queue = await listCompanyApplications(db, admin);
  expect(queue).toEqual([
    expect.objectContaining({ id: application.id, maskedEmail: 'y***@o***.com' }),
  ]);
  expect(queue[0]?.user).not.toHaveProperty('email');
  expect(JSON.stringify(queue).includes(email)).toBe(false);
  expect(await listCompanyApplications(db, foreignAdmin)).toEqual([]);
  expect(await db.membership.count({ where: { userId: user } })).toBe(0);
  await expect(
    addMembership(db, {
      userId: user,
      departmentId: institution.deptA1,
      role: 'STUDENT',
      entryYear: 2026,
    }),
  ).rejects.toThrow();
  await expect(
    db.companyAccount.update({
      where: { id: application.id },
      data: { status: 'REJECTED', reviewedById: admin, reviewedAt: new Date(), rejectReason: null },
    }),
  ).rejects.toThrow();
  const decision = {
    id: application.id,
    decision: 'APPROVE' as const,
    reason: 'Kurumsal başvuru incelendi',
  };
  expect(await errorCode(decideCompanyApplication(db, foreignAdmin, decision))).toBe(
    'RESOURCE_NOT_FOUND',
  );
  expect(await decideCompanyApplication(db, admin, decision)).toMatchObject({ status: 'VERIFIED' });
  const audit = await db.adminAuditLog.findFirstOrThrow({
    where: { targetType: 'COMPANY_ACCOUNT', targetId: application.id },
  });
  expect(audit.action).toBe('COMPANY_APPROVE');
  expect(JSON.stringify(audit.metadata)).not.toContain('ornek-firma');
});

it('firma sıralaması yalnız kendi üniversitesinde görünmeyi seçen mentorları döndürür', async () => {
  const institution = await createInstitution(db);
  const foreign = await createInstitution(db);
  const companyUser = await createUser(db, { email: `${crypto.randomUUID()}@sirket.example` });
  const makeMentor = async (departmentId: string, visible: boolean) => {
    const userId = await createUser(db);
    await addMembership(db, { userId, departmentId, role: 'ALUMNI', graduationYear: 2020 });
    await db.mentorProfile.create({
      data: {
        userId,
        isActive: true,
        companyRankingVisible: visible,
        monthlyCapacity: 4,
        sessionMinutes: 30,
        meetingModes: ['ONLINE'],
      },
    });
    return userId;
  };
  const visible = await makeMentor(institution.deptA1, true);
  const hidden = await makeMentor(institution.deptA1, false);
  const outside = await makeMentor(foreign.deptA1, true);
  const ranking = await companyMentorRanking(db, companyUser, institution.deptA1);
  const ids = ranking.map((row) => row.id);
  expect(ids).toContain(visible);
  expect(ids).not.toContain(hidden);
  expect(ids).not.toContain(outside);
  expect(ranking.find((row) => row.id === visible)).not.toHaveProperty('email');
  expect(ranking.find((row) => row.id === visible)).not.toHaveProperty('phone');
  await db.$transaction(async (tx) => {
    expect(
      (await companyMentorRanking(tx, companyUser, institution.deptA1)).map((row) => row.id),
    ).toContain(visible);
    const concurrent = await db
      .$transaction(async (otherTx) => {
        await otherTx.$executeRaw`SET LOCAL lock_timeout = '100ms'`;
        await otherTx.mentorProfile.update({
          where: { userId: visible },
          data: { companyRankingVisible: false },
        });
      })
      .catch((error: unknown) => error);
    expect(String(concurrent)).toMatch(/lock timeout/i);
  });
  await db.mentorProfile.update({
    where: { userId: visible },
    data: { companyRankingVisible: false },
  });
  expect(
    (await companyMentorRanking(db, companyUser, institution.deptA1)).map((row) => row.id),
  ).not.toContain(visible);
});

it('eşzamanlı firma başvurusu ve üye kaydı ikisi birden başarılı olamaz', async () => {
  const institution = await createInstitution(db);
  const user = await createUser(db, { email: `${crypto.randomUUID()}@sirket.example` });
  await grantRequiredConsents(db, user);
  const attempts = await Promise.allSettled([
    applyForCompany(db, user, {
      departmentId: institution.deptA1,
      companyName: 'Yarış Firma',
      contactTitle: 'Yetkili',
    }),
    addMembership(db, {
      userId: user,
      departmentId: institution.deptA1,
      role: 'STUDENT',
      entryYear: 2026,
    }),
  ]);
  expect(attempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  const [companyCount, membershipCount] = await Promise.all([
    db.companyAccount.count({ where: { userId: user } }),
    db.membership.count({ where: { userId: user, endedAt: null } }),
  ]);
  expect(companyCount + membershipCount).toBe(1);
});

it('firma adresi okul adresine dönse dahi üye beyanı kararlı biçimde reddedilir', async () => {
  const institution = await createInstitution(db, {
    studentEmailDomains: ['ogr.firma-test.example'],
  });
  const user = await createUser(db, { email: `${crypto.randomUUID()}@sirket.example` });
  await grantRequiredConsents(db, user);
  await applyForCompany(db, user, {
    departmentId: institution.deptA1,
    companyName: 'Alan Firması',
    contactTitle: 'Yetkili',
  });
  await db.user.update({
    where: { id: user },
    data: { email: `${crypto.randomUUID()}@ogr.firma-test.example` },
  });
  const actor = await loadActor(db, user, new Date());
  expect(actor).not.toBeNull();
  expect(
    await errorCode(
      declareMembership({ db, ...createTestAuth(db) }, actor!, {
        role: 'STUDENT',
        departmentId: institution.deptA1,
        entryYear: 2025,
      }),
    ),
  ).toBe('AUTH_FORBIDDEN');
  expect(await db.membership.count({ where: { userId: user, endedAt: null } })).toBe(0);
});

it('firma başvurusu veri dökümünde sahibine görünür ve hesap silinince kişisel alanları kalmaz', async () => {
  const institution = await createInstitution(db);
  const email = `${crypto.randomUUID()}@sirket.example`;
  const user = await createUser(db, { email });
  await grantRequiredConsents(db, user);
  const application = await applyForCompany(db, user, {
    departmentId: institution.deptA1,
    companyName: 'Döküm Firması',
    contactTitle: 'İnsan kaynakları',
  });
  const exported = await buildDataExport(db, user);
  expect(exported.companyAccount).toMatchObject({
    contactTitle: 'İnsan kaynakları',
    status: 'PENDING',
  });
  await deleteAccount(
    db,
    user,
    { confirmEmail: email, publishedContent: 'DELETE' },
    { removeStoredFiles: null },
  );
  expect(await db.companyAccount.findUnique({ where: { id: application.id } })).toBeNull();
});

it('firma deneyim çıktısı adlı ve anonim kayıtlarda yazarı hiçbir alanda içermez', async () => {
  const institution = await createInstitution(db);
  const foreign = await createInstitution(db);
  const author = await createUser(db, {
    name: 'Zümrüt Kocabey',
    email: `${crypto.randomUUID()}@sahip.example`,
  });
  const owner = await db.user.findUniqueOrThrow({
    where: { id: author },
    select: { name: true, email: true },
  });
  const moderator = await createUser(db);
  await addMembership(db, {
    userId: author,
    departmentId: institution.deptA1,
    role: 'STUDENT',
    entryYear: 2023,
  });
  const createExperience = (
    departmentIdAtWrite: string,
    isAnonymous: boolean,
    whatLearned: string,
  ) =>
    db.experience.create({
      data: {
        type: 'CERTIFICATE',
        authorId: author,
        departmentIdAtWrite,
        organizationName: 'Örnek kurum',
        status: 'PUBLISHED',
        publishedAt: new Date(),
        moderatedAt: new Date(),
        moderatedById: moderator,
        termYear: 2025,
        termSeason: 'SUMMER',
        whatLearned,
        advice: 'Önceden hazırlan.',
        isAnonymous,
      },
    });
  const named = await createExperience(institution.deptA1, false, 'Ekip çalışması öğrendim.');
  const anonymous = await createExperience(institution.deptA1, true, 'Sunum hazırladım.');
  const unsafe = await createExperience(institution.deptA1, false, 'Zümrüt ile çalıştım.');
  const outside = await createExperience(foreign.deptA1, false, 'Bir deneyim.');
  const { items: output } = await companyExperiences(db, institution.deptA1);
  const ids = output.map((row) => row.id);
  expect(ids).toEqual(expect.arrayContaining([named.id, anonymous.id]));
  expect(ids).not.toContain(unsafe.id);
  expect(ids).not.toContain(outside.id);
  for (const row of output.filter((item) => [named.id, anonymous.id].includes(item.id))) {
    const serialized = JSON.stringify(row);
    expect(serialized).not.toContain(owner.name);
    expect(serialized).not.toContain(owner.email);
    expect(serialized).not.toContain(author);
    expect(row).not.toHaveProperty('author');
  }
  await db.$transaction(async (tx) => {
    await companyExperiences(tx, institution.deptA1);
    const concurrent = await db
      .$transaction(async (otherTx) => {
        await otherTx.$executeRaw`SET LOCAL lock_timeout = '100ms'`;
        await otherTx.experience.update({
          where: { id: named.id },
          data: { whatLearned: 'Güncellenmiş deneyim' },
        });
      })
      .catch((error: unknown) => error);
    expect(String(concurrent)).toMatch(/lock timeout/i);
  });
});

it('firma Havuzda yalnız kendi üniversitesinin yayınını okur ve şikâyet edebilir', async () => {
  const institution = await createInstitution(db);
  const foreign = await createInstitution(db);
  const user = await createUser(db, { email: `${crypto.randomUUID()}@sirket.example` });
  const author = await createUser(db);
  const admin = await createUser(db);
  await grantRequiredConsents(db, user);
  await grantRequiredConsents(db, admin);
  await addMembership(db, { userId: admin, departmentId: institution.deptA1, role: 'ACADEMIC' });
  await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: institution.deptA1 });
  const application = await applyForCompany(db, user, {
    departmentId: institution.deptA1,
    companyName: 'Havuz Firması',
    contactTitle: 'Yetkili',
  });
  await decideCompanyApplication(db, admin, {
    id: application.id,
    decision: 'APPROVE',
    reason: 'Başvuru doğrulandı',
  });
  const question = (departmentIdAtWrite: string, status: 'PUBLISHED' | 'REVIEW') =>
    db.havuzQuestion.create({
      data: {
        authorId: author,
        departmentIdAtWrite,
        authorRole: 'STUDENT',
        text: 'Örnek soru?',
        status,
        createdAt: new Date(Date.now() - 60 * 60_000),
        visibleAt: new Date(),
        ...(status === 'PUBLISHED' ? { publishedAt: new Date() } : {}),
      },
    });
  const own = await question(institution.deptA1, 'PUBLISHED');
  const unlisted = await question(institution.deptA1, 'REVIEW');
  const outside = await question(foreign.deptA1, 'PUBLISHED');
  const result = await companyHavuzQuestions(db, institution.deptA1, 1);
  const ids = result.items.map((row) => row.id);
  expect(ids).toContain(own.id);
  expect(ids).not.toContain(unlisted.id);
  expect(ids).not.toContain(outside.id);
  await db.$transaction(async (tx) => {
    expect((await companyHavuzQuestion(tx, institution.deptA1, own.id, 1)).question.id).toBe(
      own.id,
    );
    const concurrent = await db
      .$transaction(async (otherTx) => {
        await otherTx.$executeRaw`SET LOCAL lock_timeout = '100ms'`;
        await otherTx.user.update({ where: { id: author }, data: { name: 'Güncellenmiş ad' } });
      })
      .catch((error: unknown) => error);
    expect(String(concurrent)).toMatch(/lock timeout/i);
  });
  expect(await errorCode(companyHavuzQuestion(db, institution.deptA1, outside.id, 1))).toBe(
    'RESOURCE_NOT_FOUND',
  );
  expect(
    await errorCode(
      reportCompanyHavuz(db, user, {
        id: outside.id,
        target: 'QUESTION',
        reason: 'İçerik uygunsuz',
      }),
    ),
  ).toBe('RESOURCE_NOT_FOUND');
  expect(
    await reportCompanyHavuz(db, user, {
      id: own.id,
      target: 'QUESTION',
      reason: 'İçerik uygunsuz',
    }),
  ).toHaveProperty('id');
  await db.user.update({ where: { id: user }, data: { banned: true } });
  expect(
    await errorCode(
      reportCompanyHavuz(db, user, { id: own.id, target: 'QUESTION', reason: 'İçerik uygunsuz' }),
    ),
  ).toBe('AUTH_FORBIDDEN');
});

it('ücretsiz veya üniversite e-postası ve etkin üyelik firma başvurusunda reddedilir', async () => {
  const institution = await createInstitution(db);
  for (const email of [
    `${crypto.randomUUID()}@gmail.com`,
    `${crypto.randomUUID()}@ogr.iu.edu.tr`,
  ]) {
    const user = await createUser(db, { email });
    await grantRequiredConsents(db, user);
    expect(
      await errorCode(
        applyForCompany(db, user, {
          departmentId: institution.deptA1,
          companyName: 'Örnek Firma',
          contactTitle: 'Yetkili',
        }),
      ),
    ).toBe('EMAIL_DOMAIN_NOT_ALLOWED');
  }
  const inactive = await createUser(db, { email: `${crypto.randomUUID()}@sirket.example` });
  await grantRequiredConsents(db, inactive);
  await db.department.update({ where: { id: institution.deptA2 }, data: { isActive: false } });
  expect(
    await errorCode(
      applyForCompany(db, inactive, {
        departmentId: institution.deptA2,
        companyName: 'Örnek Firma',
        contactTitle: 'Yetkili',
      }),
    ),
  ).toBe('RESOURCE_NOT_FOUND');
  const member = await createUser(db, { email: `${crypto.randomUUID()}@sirket.example` });
  await addMembership(db, {
    userId: member,
    departmentId: institution.deptA1,
    role: 'STUDENT',
    entryYear: 2026,
  });
  await grantRequiredConsents(db, member);
  expect(
    await errorCode(
      applyForCompany(db, member, {
        departmentId: institution.deptA1,
        companyName: 'Örnek Firma',
        contactTitle: 'Yetkili',
      }),
    ),
  ).toBe('AUTH_FORBIDDEN');
});
