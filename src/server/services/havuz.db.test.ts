import { afterAll, expect, it } from 'vitest';
import { createTestPrisma } from '@/test/db';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import { isCodedError } from '@/lib/errors';
import * as havuz from './havuz';
import { listHavuzModeration, moderateHavuz } from './havuz-moderation';
import { publishDueHavuz } from './havuz-publication';

const db = createTestPrisma();
afterAll(() => db.$disconnect());
const code = async (promise: Promise<unknown>) => {
  const error = await promise.catch((e: unknown) => e);
  return isCodedError(error) ? error.code : null;
};

it('bekleme, üniversite, yazar, inceleme, sınır ve bölüm moderasyonu birlikte korunur', async () => {
  const inst = await createInstitution(db);
  const member = async (departmentId: string, role: 'STUDENT' | 'ACADEMIC' = 'STUDENT') => {
    const id = await createUser(db);
    await addMembership(db, {
      userId: id,
      departmentId,
      role,
      ...(role === 'STUDENT' ? { entryYear: 2024 } : {}),
    });
    await grantRequiredConsents(db, id);
    return id;
  };
  const otherUniversity = await createInstitution(db);
  const author = await member(inst.deptA1),
    peer = await member(inst.deptA2),
    foreign = await member(otherUniversity.deptA1);
  const admin = await member(inst.deptA1, 'ACADEMIC'),
    wrongAdmin = await member(inst.deptA2, 'ACADEMIC');
  await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: inst.deptA1 });
  await addGrant(db, { userId: wrongAdmin, scope: 'DEPARTMENT', departmentId: inst.deptA2 });
  const start = new Date('2035-06-01T10:00:00Z');
  const before = new Date(start.getTime() + 14 * 60000),
    after = new Date(start.getTime() + 16 * 60000);
  const q = await havuz.createHavuzQuestion(
    db,
    author,
    { text: 'Fen fakültesi nerede bulunuyor?', category: 'CAMPUS' },
    start,
  );
  expect((await havuz.getHavuzQuestion(db, author, { id: q.id }, before)).text).toContain('Fen');
  expect(await code(havuz.getHavuzQuestion(db, peer, { id: q.id }, before))).toBe(
    'RESOURCE_NOT_FOUND',
  );
  expect(
    (await havuz.searchHavuz(db, peer, { q: 'fakültesi' }, before)).items.some(
      (x) => x.id === q.id,
    ),
  ).toBe(false);
  await publishDueHavuz(db, before);
  expect(await code(havuz.getHavuzQuestion(db, peer, { id: q.id }, before))).toBe(
    'RESOURCE_NOT_FOUND',
  );
  await publishDueHavuz(db, after);
  expect((await havuz.getHavuzQuestion(db, peer, { id: q.id }, after)).text).toContain('Fen');
  expect(await code(havuz.getHavuzQuestion(db, foreign, { id: q.id }, after))).toBe(
    'RESOURCE_NOT_FOUND',
  );
  expect(
    (await havuz.searchHavuz(db, peer, { q: 'fakültesi' }, after)).items.some((x) => x.id === q.id),
  ).toBe(true);
  expect(await code(havuz.interestHavuzQuestion(db, author, { id: q.id }, after))).toBe(
    'RESOURCE_NOT_FOUND',
  );
  await havuz.interestHavuzQuestion(db, peer, { id: q.id }, after);
  await havuz.interestHavuzQuestion(db, peer, { id: q.id }, after);
  expect(await db.havuzInterest.count({ where: { questionId: q.id } })).toBe(1);
  const flagged = await havuz.createHavuzQuestion(
    db,
    author,
    { text: 'Yarın MEYDAN için buluşalım mı?', category: 'CAMPUS' },
    start,
  );
  await publishDueHavuz(db, after);
  expect(await code(havuz.getHavuzQuestion(db, peer, { id: flagged.id }, after))).toBe(
    'RESOURCE_NOT_FOUND',
  );
  expect(
    (await listHavuzModeration(db, admin, after)).questions.some((x) => x.id === flagged.id),
  ).toBe(true);
  expect(
    await code(
      moderateHavuz(
        db,
        wrongAdmin,
        { target: 'QUESTION', id: flagged.id, decision: 'PUBLISH' },
        after,
      ),
    ),
  ).toBe('RESOURCE_NOT_FOUND');
  await moderateHavuz(
    db,
    admin,
    { target: 'QUESTION', id: flagged.id, decision: 'PUBLISH' },
    after,
  );
  expect((await havuz.getHavuzQuestion(db, peer, { id: flagged.id }, after)).text).toContain(
    'MEYDAN',
  );
  for (let i = 0; i < 3; i++)
    await havuz.createHavuzQuestion(
      db,
      author,
      { text: `Kampüs sorusu numara ${i}`, category: 'CAMPUS' },
      start,
    );
  expect(
    await code(
      havuz.createHavuzQuestion(
        db,
        author,
        { text: 'Bu soru sınırı aşıyor mu?', category: 'OTHER' },
        start,
      ),
    ),
  ).toBe('RATE_LIMITED');
});
