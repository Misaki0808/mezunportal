import { randomUUID } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { createTestPrisma } from '@/test/db';
import { queryCounter } from '@/test/query-counter';
import { letterMarker } from '@/test/markers';
import {
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import { interviewQuerySchema } from '@/contracts/interview-questions';
import { getInterviewQuestions } from './interview-questions';

const db = createTestPrisma();
afterAll(() => db.$disconnect());
const filters = (companyId: string) => interviewQuerySchema.parse({ companyId });
async function fixture(authorName = 'Deniz Yılmaz') {
  const institution = await createInstitution(db);
  const other = await createInstitution(db);
  const viewer = await createUser(db);
  await addMembership(db, {
    userId: viewer,
    departmentId: institution.deptA1,
    role: 'STUDENT',
    entryYear: 2023,
  });
  await grantRequiredConsents(db, viewer);
  const key = randomUUID();
  const company = await db.company.create({
    data: { name: `Şirket ${key}`, normalizedName: key, aliases: [] },
    select: { id: true },
  });
  const authors = await Promise.all([0, 1, 2].map(() => createUser(db, { name: authorName })));
  const moderator = await createUser(db);
  return { institution, other, viewer, company, authors, moderator };
}
async function addExperience(
  w: Awaited<ReturnType<typeof fixture>>,
  author: string,
  departmentId: string,
  questions: string[],
  anonymous = true,
) {
  return db.experience.create({
    data: {
      authorId: author,
      departmentIdAtWrite: departmentId,
      companyId: w.company.id,
      organizationName: 'Şirket',
      type: 'INTERNSHIP',
      termYear: 2025,
      termSeason: 'SUMMER',
      durationWeeks: 8,
      pay: 'PAID',
      applicationChannel: 'REFERRAL',
      status: 'PUBLISHED',
      moderatedAt: new Date(),
      moderatedById: w.moderator,
      publishedAt: new Date(),
      whatLearned: 'Öğrendim',
      advice: 'Çalışın',
      isAnonymous: anonymous,
      interviewQuestions: questions,
      processSteps: [{ title: 'Süreç', description: 'Takımda nasıl çalışırsın?' }],
    },
    select: { id: true },
  });
}
it('tekil anonim tüyolar görünür, kimlikli metinler düşer; K-07 ve hesap durumları her sorguda uygulanır', async () => {
  const marker = letterMarker();
  const authorFirst = `Deniz${marker}`;
  const w = await fixture(`${authorFirst} Yılmaz`);
  // Şirket sözlüğü genel döner; başka testten aynı ilk adı taşıyan bir şirket gelmesi mümkündür.
  const unrelatedCompany = await db.company.create({
    data: { name: `Deniz ${marker}`, normalizedName: marker, aliases: [] },
  });
  const email = `biri-${marker}@ornek.test`;
  const foreignQuestion = `Yabancı gizli ${marker}?`;
  const personal = [`${authorFirst}ʼin cevabı nedir?`, `Mail: ${email}`];
  const tips = ['SQL örneği hazırla.', 'Varsayımlarını açıkla.', 'Projeni sonuçla anlat.'];
  const rows = [];
  for (const [index, author] of w.authors.entries()) {
    rows.push(await addExperience(w, author, w.institution.deptA1, [tips[index]!, ...personal]));
  }
  const foreign = await createUser(db, { name: 'Yabancı Kişi' });
  await addExperience(w, foreign, w.other.deptA1, [foreignQuestion]);
  for (let i = 0; i < 2; i++) {
    const otherAuthor = await createUser(db, { name: `Başka Kullanıcı ${i}` });
    await addExperience(w, otherAuthor, w.other.deptA1, [foreignQuestion]);
  }
  let result = await getInterviewQuestions(db, w.viewer, filters(w.company.id));
  expect(result.groups).toHaveLength(1);
  expect(result.groups[0]!.questions).toEqual(
    expect.arrayContaining([
      ...tips.map((text) => ({ text, category: 'QUESTION' })),
      { text: 'Takımda nasıl çalışırsın?', category: 'PROCESS' },
    ]),
  );
  expect(result.companies.some((company) => company.id === unrelatedCompany.id)).toBe(true);
  expect(JSON.stringify(result)).not.toContain(authorFirst);
  expect(JSON.stringify(result)).not.toContain(email);
  expect(JSON.stringify(result)).not.toContain(foreignQuestion);
  expect(JSON.stringify(result)).not.toContain('authorId');
  expect(result.groups[0]!.questions.filter((tip) => tip.category === 'PROCESS')).toHaveLength(3);
  const includesTip = (bank: typeof result, text: string) =>
    bank.groups.some((group) => group.questions.some((tip) => tip.text === text));
  const sector = await db.sector.create({
    data: { name: 'Test sektör', normalizedName: randomUUID() },
  });
  await db.company.update({ where: { id: w.company.id }, data: { sectorId: sector.id } });
  expect(
    (await getInterviewQuestions(db, w.viewer, { ...filters(w.company.id), sectorId: sector.id }))
      .groups,
  ).toHaveLength(1);
  expect(
    (await getInterviewQuestions(db, w.viewer, { ...filters(w.company.id), sectorId: 'olmayan' }))
      .groups,
  ).toEqual([]);
  expect(
    (await getInterviewQuestions(db, w.viewer, { ...filters(w.company.id), q: 'yoktur' })).groups,
  ).toEqual([]);
  for (const author of w.authors) expect(JSON.stringify(result)).not.toContain(author);
  await db.user.update({ where: { id: w.authors[0]! }, data: { banned: true } });
  result = await getInterviewQuestions(db, w.viewer, filters(w.company.id));
  expect(includesTip(result, tips[0]!)).toBe(false);
  expect(includesTip(result, tips[1]!)).toBe(true);
  await db.user.update({ where: { id: w.authors[0]! }, data: { banned: false } });
  await db.experience.update({
    where: { id: rows[0]!.id },
    data: { status: 'DRAFT', moderatedAt: null, moderatedById: null, publishedAt: null },
  });
  expect(
    includesTip(await getInterviewQuestions(db, w.viewer, filters(w.company.id)), tips[0]!),
  ).toBe(false);
  await db.experience.update({
    where: { id: rows[0]!.id },
    data: {
      status: 'PUBLISHED',
      moderatedAt: new Date(),
      moderatedById: w.moderator,
      publishedAt: new Date(),
    },
  });
  await db.user.update({ where: { id: w.authors[1]! }, data: { deletedAt: new Date() } });
  result = await getInterviewQuestions(db, w.viewer, filters(w.company.id));
  expect(includesTip(result, tips[1]!)).toBe(false);
  expect(includesTip(result, tips[0]!)).toBe(true);
});
it('başka bir kaynak yazarın adını içeren tüyo yayımlanmaz', async () => {
  const w = await fixture();
  const named = await createUser(db, { name: 'Nehir Akın' });
  await addExperience(w, named, w.institution.deptA1, []);
  for (const author of w.authors) {
    await addExperience(w, author, w.institution.deptA1, ['Néhirʼin görüşü nedir?']);
  }
  const result = await getInterviewQuestions(db, w.viewer, filters(w.company.id));
  // Diğer şirketlerin adları sözlükte aynı metni içerebilir; kişisel soru gruplarda aranır.
  expect(JSON.stringify(result.groups)).not.toContain('Néhir');
  expect(JSON.stringify(result)).not.toContain(named);
});
it('1000 deneyimde sorgu sayısı kayıt başına artmaz', async () => {
  const w = await fixture();
  for (const author of w.authors)
    await addExperience(w, author, w.institution.deptA1, ['SQL nedir?']);
  const baseline = queryCounter(db);
  await getInterviewQuestions(baseline.client, w.viewer, filters(w.company.id));
  await db.experience.createMany({
    data: Array.from({ length: 1000 }, (_, index) => ({
      authorId: w.authors[index % 3]!,
      departmentIdAtWrite: w.institution.deptA1,
      companyId: w.company.id,
      organizationName: 'Şirket',
      type: 'INTERNSHIP' as const,
      termYear: 2025,
      termSeason: 'SUMMER' as const,
      durationWeeks: 8,
      pay: 'PAID' as const,
      applicationChannel: 'REFERRAL' as const,
      status: 'PUBLISHED' as const,
      moderatedAt: new Date(),
      moderatedById: w.moderator,
      publishedAt: new Date(),
      whatLearned: 'Öğrendim',
      advice: 'Çalışın',
      interviewQuestions: [`SQL nedir ${index}?`],
    })),
  });
  const queries = queryCounter(db);
  const result = await getInterviewQuestions(queries.client, w.viewer, filters(w.company.id));
  expect(result.groups.length).toBeGreaterThan(0);
  expect(queries.count()).toBeGreaterThan(0);
  // Aktör tek ilişkili Prisma çağrısı yerine dört sıralı model çağrısı kullanır (+3 sabit sorgu).
  expect(queries.count()).toBeLessThanOrEqual(11);
  expect(queries.count()).toBe(baseline.count());
}, 15000);

it('yalnız güvenli şirketleri sayar, sayfalar ve filtreleri bütün sonuçlarda uygular', async () => {
  const w = await fixture();
  const sector = await db.sector.create({
    data: { name: 'Sayfalama sektörü', normalizedName: randomUUID() },
  });
  for (let i = 0; i < 13; i++) {
    const key = randomUUID();
    const company = await db.company.create({
      data: {
        name: `Sayfa Şirketi ${String(i).padStart(2, '0')}`,
        normalizedName: key,
        aliases: [],
        sectorId: sector.id,
      },
    });
    const authors = w.authors.slice(0, 1);
    await db.experience.createMany({
      data: authors.map((authorId) => ({
        authorId,
        departmentIdAtWrite: w.institution.deptA1,
        companyId: company.id,
        organizationName: company.name,
        type: 'INTERNSHIP' as const,
        termYear: 2025,
        termSeason: 'SUMMER' as const,
        durationWeeks: 8,
        pay: 'PAID' as const,
        applicationChannel: 'REFERRAL' as const,
        status: 'PUBLISHED' as const,
        moderatedAt: new Date(),
        moderatedById: w.moderator,
        publishedAt: new Date(),
        whatLearned: 'Öğrendim',
        advice: 'Çalışın',
        interviewQuestions: [
          i === 12 ? 'SQL için beni test@example.invalid adresinden bul.' : 'SQL örneği hazırla.',
        ],
      })),
    });
  }
  const query = interviewQuerySchema.parse({ sectorId: sector.id, q: 'SQL' });
  const first = await getInterviewQuestions(db, w.viewer, query);
  const second = await getInterviewQuestions(db, w.viewer, { ...query, page: 2 });
  expect(first.total).toBe(12);
  expect(first.groups).toHaveLength(10);
  expect(second.total).toBe(12);
  expect(second.groups).toHaveLength(2);
  expect(second.groups[0]?.companyName).toBe('Sayfa Şirketi 10');
  expect(JSON.stringify([first.groups, second.groups])).not.toContain('Sayfa Şirketi 12');
  expect((await getInterviewQuestions(db, w.viewer, { ...query, q: 'bulunmayan' })).total).toBe(0);
  expect((await getInterviewQuestions(db, w.viewer, { ...query, page: 99 })).page).toBe(2);
});
