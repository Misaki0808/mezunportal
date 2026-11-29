import { afterAll, expect, it } from 'vitest';
import { createTestPrisma } from '@/test/db';
import {
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import { isCodedError } from '@/lib/errors';
import * as h from './havuz';
import { publishDueHavuz } from './havuz-publication';

const db = createTestPrisma();
afterAll(() => db.$disconnect());
const time = new Date('2030-06-17T10:00:00Z');
const plus = (t: Date, ms: number) => new Date(t.getTime() + ms);
const code = async (p: Promise<unknown>) => {
  const result = await p.catch((e: unknown) => e);
  return isCodedError(result) ? result.code : null;
};
async function member(departmentId: string, options: { banned?: boolean; pending?: boolean } = {}) {
  const userId = await createUser(db, { banned: options.banned });
  await addMembership(db, {
    userId,
    departmentId,
    role: 'STUDENT',
    entryYear: 2024,
    status: options.pending ? 'PENDING' : 'VERIFIED',
  });
  await grantRequiredConsents(db, userId);
  return userId;
}
async function question(userId: string, now = time) {
  return h.createHavuzQuestion(
    db,
    userId,
    { text: 'Kütüphane giriş kapısı nerede bulunuyor?', category: 'CAMPUS' },
    now,
  );
}

it('R2: soru hakkı İstanbul 23:59:59.999 sonrası tam 00:00 yenilenir', async () => {
  const inst = await createInstitution(db);
  const user = await member(inst.deptA1);
  const before = new Date('2030-06-17T20:59:59.999Z');
  for (let i = 0; i < 5; i++) await question(user, before);
  expect(await code(question(user, before))).toBe('RATE_LIMITED');
  await expect(question(user, new Date('2030-06-17T21:00:00Z'))).resolves.toHaveProperty('id');
});

it('R2: cevap hakkı İstanbul 23:59:59.999 sonrası tam 00:00 yenilenir', async () => {
  const inst = await createInstitution(db);
  const asker = await member(inst.deptA1),
    author = await member(inst.deptA2);
  const q = await question(asker);
  await publishDueHavuz(db, plus(time, 15 * 60_000));
  const before = new Date('2030-06-17T20:59:59.999Z');
  const answer = (now: Date) =>
    h.createHavuzAnswer(
      db,
      author,
      { questionId: q.id, text: 'Merkez binanın yanındaki kapıyı kullanabilirsin.' },
      now,
    );
  for (let i = 0; i < 20; i++) await answer(before);
  expect(await code(answer(before))).toBe('RATE_LIMITED');
  await expect(answer(new Date('2030-06-17T21:00:00Z'))).resolves.toHaveProperty('id');
});

it('R2: yüz yayınlı cevap bulunan soruda yazar yeni bekleyen cevabını hemen görebilir', async () => {
  const inst = await createInstitution(db);
  const asker = await member(inst.deptA1),
    prior = await member(inst.deptA1),
    author = await member(inst.deptA2);
  const old = new Date('2030-06-01T10:00:00Z');
  const q = await question(asker, old);
  await publishDueHavuz(db, plus(old, 15 * 60_000));
  // Önceki beş güne yayılmış yirmişer cevap: günlük sınırla tutarlı dolu bir soru.
  await db.havuzAnswer.createMany({
    data: Array.from({ length: 100 }, (_, i) => {
      const createdAt = plus(old, (Math.floor(i / 20) + 1) * 24 * 60 * 60_000 + i * 1000);
      const publishedAt = plus(createdAt, 15 * 60_000);
      return {
        questionId: q.id,
        authorId: prior,
        authorRole: 'STUDENT' as const,
        departmentIdAtWrite: inst.deptA1,
        text: `Geçerli önceki cevap ${i}`,
        status: 'PUBLISHED' as const,
        createdAt,
        visibleAt: publishedAt,
        publishedAt,
      };
    }),
  });
  const selected = await db.havuzAnswer.findFirstOrThrow({
    where: { questionId: q.id, text: 'Geçerli önceki cevap 99' },
  });
  await db.havuzAnswer.update({ where: { id: selected.id }, data: { isSelected: true } });
  const mine = await h.createHavuzAnswer(
    db,
    author,
    { questionId: q.id, text: 'Yeni bekleyen cevabım görünmeli.' },
    time,
  );
  const detail = await h.getHavuzQuestion(db, author, { id: q.id }, time);
  expect(detail.answers[0]?.id).toBe(selected.id);
  expect(detail.answers.map((a) => a.id)).toContain(mine.id);
  expect(detail.answers.filter((a) => a.status === 'PUBLISHED')).toHaveLength(50);
  expect(detail.nextAnswerCursor).toBeTruthy();
  const second = await h.getHavuzQuestion(
    db,
    author,
    { id: q.id, answerCursor: detail.nextAnswerCursor! },
    time,
  );
  expect(second.answers.map((a) => a.id)).toContain(mine.id);
  expect(second.answers.filter((a) => a.status === 'PUBLISHED')).toHaveLength(50);
  const firstIds = detail.answers.filter((a) => a.status === 'PUBLISHED').map((a) => a.id);
  const secondIds = second.answers.filter((a) => a.status === 'PUBLISHED').map((a) => a.id);
  expect(new Set([...firstIds, ...secondIds]).size).toBe(100);
  expect(second.nextAnswerCursor).toBeNull();
  const peer = await h.getHavuzQuestion(db, asker, { id: q.id }, time);
  expect(peer.answers.map((a) => a.id)).not.toContain(mine.id);
  expect(new Set(detail.answers.map((a) => a.id)).size).toBe(detail.answers.length);
});
