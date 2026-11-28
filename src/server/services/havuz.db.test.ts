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

it('cevap, beğeni, onay seçimi ve şikâyet yalnız izinli kapsamda, puanlar yarışta tekil kalır', async () => {
  const inst = await createInstitution(db);
  const user = async (departmentId = inst.deptA1) => {
    const id = await createUser(db);
    await addMembership(db, { userId: id, departmentId, role: 'STUDENT', entryYear: 2024 });
    await grantRequiredConsents(db, id);
    return id;
  };
  const asker = await user(),
    one = await user(),
    two = await user(),
    other = await user(inst.deptA2);
  const admin = await user();
  await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: inst.deptA1 });
  await db.pointRule.createMany({
    data: [
      { action: 'FAQ_QUESTION_PUBLISHED', points: 2, delayDays: 0 },
      { action: 'FAQ_ANSWER_SELECTED', points: 5, delayDays: 0 },
      { action: 'FAQ_ANSWER_PARTICIPATION', points: 1, delayDays: 0 },
    ],
    skipDuplicates: true,
  });
  const t0 = new Date('2036-05-01T10:00:00Z');
  const t1 = new Date(t0.getTime() + 16 * 60000);
  const t2 = new Date(t1.getTime() + 16 * 60000);
  const question = await havuz.createHavuzQuestion(
    db,
    asker,
    { text: 'Kampüste öğrenci kulüpleri nerede?', category: 'CAMPUS' },
    t0,
  );
  await publishDueHavuz(db, t1);
  const a = await havuz.createHavuzAnswer(
    db,
    one,
    { questionId: question.id, text: 'Merkez binanın girişinde duyuru panosu var.' },
    t1,
  );
  const b = await havuz.createHavuzAnswer(
    db,
    two,
    { questionId: question.id, text: 'Öğrenci işleri de yol gösterebilir.' },
    t1,
  );
  expect((await havuz.getHavuzQuestion(db, asker, { id: question.id }, t1)).answers).toHaveLength(
    0,
  );
  expect(
    (await havuz.getHavuzQuestion(db, one, { id: question.id }, t1)).answers.map((row) => row.id),
  ).toEqual([a.id]);
  await publishDueHavuz(db, t2);
  await publishDueHavuz(db, t2);
  expect(await db.inAppNotification.count({ where: { userId: asker, kind: 'havuzAnswer' } })).toBe(
    2,
  );
  expect(await code(havuz.likeHavuzAnswer(db, one, { id: a.id }, t2))).toBe('RESOURCE_NOT_FOUND');
  await havuz.likeHavuzAnswer(db, two, { id: a.id }, t2);
  await havuz.likeHavuzAnswer(db, two, { id: a.id }, t2);
  expect(await db.havuzLike.count({ where: { answerId: a.id } })).toBe(1);
  expect(await code(havuz.selectHavuzAnswer(db, other, { id: a.id }, t2))).toBe(
    'RESOURCE_NOT_FOUND',
  );
  await havuz.selectHavuzAnswer(db, asker, { id: a.id }, t2);
  await havuz.selectHavuzAnswer(db, asker, { id: b.id }, t2);
  await havuz.selectHavuzAnswer(db, asker, { id: a.id }, t2);
  await Promise.all([
    havuz.selectHavuzAnswer(db, asker, { id: a.id }, t2),
    havuz.selectHavuzAnswer(db, asker, { id: b.id }, t2),
  ]);
  const selected = await db.havuzAnswer.findMany({
    where: { questionId: question.id, isSelected: true },
  });
  expect(selected).toHaveLength(1);
  for (const [answer, authorId] of [
    [a, one],
    [b, two],
  ] as const) {
    const entries = await db.pointEntry.findMany({
      where: {
        userId: authorId,
        status: 'FINAL',
        OR: [
          { sourceType: 'FAQ_ANSWER', sourceId: answer.id, action: 'FAQ_ANSWER_SELECTED' },
          { sourceType: 'FAQ_REQUEST', sourceId: question.id, action: 'FAQ_ANSWER_PARTICIPATION' },
        ],
      },
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]?.action).toBe(
      answer.id === selected[0]!.id ? 'FAQ_ANSWER_SELECTED' : 'FAQ_ANSWER_PARTICIPATION',
    );
  }
  const report = await havuz.reportHavuz(
    db,
    other,
    { id: a.id, target: 'ANSWER', reason: 'Bu içerik uygunsuz görünüyor.' },
    t2,
  );
  expect(
    await code(
      havuz.reportHavuz(
        db,
        other,
        { id: a.id, target: 'ANSWER', reason: 'Tekrarlanan şikâyet denemesi.' },
        t2,
      ),
    ),
  ).toBe('REPORT_ALREADY_OPEN');
  const queue = await listHavuzModeration(db, admin, t2);
  expect(queue.reports.some((row) => row.id === report.id)).toBe(true);
  const { resolveHavuzReport } = await import('./havuz-report-moderation');
  const wrongAdmin = await user(inst.deptA2);
  await addGrant(db, { userId: wrongAdmin, scope: 'DEPARTMENT', departmentId: inst.deptA2 });
  expect(
    await code(
      resolveHavuzReport(
        db,
        wrongAdmin,
        { id: report.id, decision: 'REMOVE', reason: 'İçerik incelemesi' },
        t2,
      ),
    ),
  ).toBe('RESOURCE_NOT_FOUND');
  await resolveHavuzReport(
    db,
    admin,
    { id: report.id, decision: 'REMOVE', reason: 'İçerik incelemesi' },
    t2,
  );
  expect(
    (await havuz.getHavuzQuestion(db, other, { id: question.id }, t2)).answers.some(
      (row) => row.id === a.id,
    ),
  ).toBe(false);
});

it('askı ve doğrulanmamışlık yazmayı kapatır; işaretli cevap onaysız 15 dakika sonra da görünmez', async () => {
  const inst = await createInstitution(db);
  const member = async (options: { banned?: boolean; verified?: boolean } = {}) => {
    const id = await createUser(db, { banned: options.banned });
    await addMembership(db, {
      userId: id,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      entryYear: 2024,
      ...(options.verified === false ? { status: 'PENDING' as const } : {}),
    });
    await grantRequiredConsents(db, id);
    return id;
  };
  const author = await member(),
    peer = await member(),
    suspended = await member({ banned: true }),
    unverified = await member({ verified: false });
  const t0 = new Date('2037-06-01T10:00:00Z'),
    t1 = new Date(t0.getTime() + 16 * 60000),
    t2 = new Date(t1.getTime() + 16 * 60000);
  await expect(
    havuz.createHavuzQuestion(
      db,
      suspended,
      { text: 'Askıda soru gönderme denemesi', category: 'OTHER' },
      t0,
    ),
  ).rejects.toThrow();
  await expect(
    havuz.createHavuzQuestion(
      db,
      unverified,
      { text: 'Doğrulanmadan soru gönderme denemesi', category: 'OTHER' },
      t0,
    ),
  ).rejects.toThrow();
  const q = await havuz.createHavuzQuestion(
    db,
    author,
    { text: 'Öğrenci kulübünün etkinliği nerede?', category: 'CAMPUS' },
    t0,
  );
  await publishDueHavuz(db, t1);
  const a = await havuz.createHavuzAnswer(
    db,
    peer,
    { questionId: q.id, text: 'Yarın YÜRÜYÜŞ için buluşalım.' },
    t1,
  );
  expect(a.status).toBe('REVIEW');
  await publishDueHavuz(db, t2);
  expect((await havuz.getHavuzQuestion(db, author, { id: q.id }, t2)).answers).toHaveLength(0);
  expect(
    (await havuz.getHavuzQuestion(db, peer, { id: q.id }, t2)).answers.map((x) => x.id),
  ).toContain(a.id);
  const admin = await member();
  await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: inst.deptA1 });
  await moderateHavuz(db, admin, { target: 'ANSWER', id: a.id, decision: 'PUBLISH' }, t2);
  expect(
    (await havuz.getHavuzQuestion(db, author, { id: q.id }, t2)).answers.map((x) => x.id),
  ).toContain(a.id);
});

it('veritabanı arşive kimlik iliştirmeyi ve 15 dakikadan kısa beklemeyi engeller', async () => {
  const inst = await createInstitution(db);
  const author = await createUser(db);
  const t = new Date('2038-01-01T12:00:00Z');
  await expect(
    db.havuzQuestion.create({
      data: {
        authorId: author,
        authorRole: 'STUDENT',
        departmentIdAtWrite: inst.deptA1,
        text: 'Arşiv sorusu',
        isArchive: true,
        status: 'PUBLISHED',
        visibleAt: t,
        publishedAt: t,
        createdAt: t,
      },
    }),
  ).rejects.toThrow();
  await expect(
    db.havuzQuestion.create({
      data: {
        authorId: author,
        authorRole: 'STUDENT',
        departmentIdAtWrite: inst.deptA1,
        text: 'Bekleme olmadan yazılan soru',
        status: 'WAITING',
        visibleAt: new Date(t.getTime() + 14 * 60000),
        createdAt: t,
      },
    }),
  ).rejects.toThrow();
  await expect(
    db.havuzQuestion.create({
      data: {
        authorId: author,
        authorRole: 'STUDENT',
        departmentIdAtWrite: inst.deptA1,
        text: 'Beklemeden yayınlanamaz',
        status: 'PUBLISHED',
        visibleAt: new Date(t.getTime() + 15 * 60000),
        publishedAt: t,
        createdAt: t,
      },
    }),
  ).rejects.toThrow();
});

it('yazar bekleme sırasında askıya alınırsa yayınlanmaz; askı kalkınca tekrar tarama yayınlar', async () => {
  const inst = await createInstitution(db);
  const author = await createUser(db);
  const viewer = await createUser(db);
  for (const id of [author, viewer]) {
    await addMembership(db, {
      userId: id,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      entryYear: 2024,
    });
    await grantRequiredConsents(db, id);
  }
  const start = new Date('2039-01-01T10:00:00Z');
  const due = new Date(start.getTime() + 16 * 60000);
  const q = await havuz.createHavuzQuestion(
    db,
    author,
    { text: 'Bölüm binası hangi tarafta?', category: 'CAMPUS' },
    start,
  );
  await db.user.update({ where: { id: author }, data: { banned: true } });
  await publishDueHavuz(db, due);
  expect(await code(havuz.getHavuzQuestion(db, viewer, { id: q.id }, due))).toBe(
    'RESOURCE_NOT_FOUND',
  );
  expect((await db.havuzQuestion.findUniqueOrThrow({ where: { id: q.id } })).status).toBe(
    'WAITING',
  );
  await db.user.update({ where: { id: author }, data: { banned: false } });
  await publishDueHavuz(db, due);
  expect((await havuz.getHavuzQuestion(db, viewer, { id: q.id }, due)).id).toBe(q.id);
});

it.each(['DELETE', 'ANONYMIZE'] as const)(
  'hesap silme (%s) ve veri dökümü Havuz verisini de kapsar',
  async (choice) => {
    const inst = await createInstitution(db);
    const author = await createUser(db),
      other = await createUser(db);
    for (const id of [author, other]) {
      await addMembership(db, {
        userId: id,
        departmentId: inst.deptA1,
        role: 'STUDENT',
        entryYear: 2024,
      });
      await grantRequiredConsents(db, id);
    }
    const start = new Date('2040-01-01T10:00:00Z'),
      due = new Date(start.getTime() + 16 * 60000);
    const question = await havuz.createHavuzQuestion(
      db,
      author,
      { text: 'Yalnız sahibin dökümündeki soru', category: 'OTHER' },
      start,
    );
    await publishDueHavuz(db, due);
    await havuz.interestHavuzQuestion(db, other, { id: question.id }, due);
    const { buildDataExport } = await import('./dataExport');
    const exported = await buildDataExport(db, author, due);
    expect(exported.havuz.questions.map((row) => row.id)).toContain(question.id);
    expect(JSON.stringify(exported.havuz)).not.toContain(other);
    const { deleteAccount } = await import('./accountDeletion');
    const email = (
      await db.user.findUniqueOrThrow({ where: { id: author }, select: { email: true } })
    ).email;
    await deleteAccount(
      db,
      author,
      { publishedContent: choice, confirmEmail: email },
      { removeStoredFiles: null },
      due,
    );
    const row = await db.havuzQuestion.findUniqueOrThrow({ where: { id: question.id } });
    expect(row.authorId).toBeNull();
    expect(row.authorRole).toBeNull();
    if (choice === 'DELETE') {
      expect(row.status).toBe('DELETED');
      expect(row.text).not.toContain('Yalnız sahibin');
      expect(await code(havuz.getHavuzQuestion(db, other, { id: question.id }, due))).toBe(
        'RESOURCE_NOT_FOUND',
      );
    } else {
      expect(row.status).toBe('PUBLISHED');
      expect(
        (await havuz.getHavuzQuestion(db, other, { id: question.id }, due)).authorName,
      ).toBeNull();
    }
  },
);

it('aynı yazarın aynı soruya birden çok cevabı ek katılım puanı oluşturmaz', async () => {
  const inst = await createInstitution(db);
  const asker = await createUser(db),
    author = await createUser(db);
  for (const userId of [asker, author]) {
    await addMembership(db, {
      userId,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      entryYear: 2024,
    });
    await grantRequiredConsents(db, userId);
  }
  await db.pointRule.createMany({
    data: [
      { action: 'FAQ_QUESTION_PUBLISHED', points: 2, delayDays: 0 },
      { action: 'FAQ_ANSWER_SELECTED', points: 5, delayDays: 0 },
      { action: 'FAQ_ANSWER_PARTICIPATION', points: 1, delayDays: 0 },
    ],
    skipDuplicates: true,
  });
  const t0 = new Date('2041-01-01T10:00:00Z'),
    t1 = new Date(t0.getTime() + 16 * 60000),
    t2 = new Date(t1.getTime() + 16 * 60000);
  const question = await havuz.createHavuzQuestion(
    db,
    asker,
    { text: 'Kulüplere nereden ulaşabilirim?', category: 'CAMPUS' },
    t0,
  );
  await publishDueHavuz(db, t1);
  const a = await havuz.createHavuzAnswer(
    db,
    author,
    { questionId: question.id, text: 'Öğrenci işleri size yön gösterir.' },
    t1,
  );
  const b = await havuz.createHavuzAnswer(
    db,
    author,
    { questionId: question.id, text: 'Ayrıca fakülte panosuna bakabilirsin.' },
    t1,
  );
  await publishDueHavuz(db, t2);
  const earned = () =>
    db.pointEntry.findMany({
      where: {
        userId: author,
        status: 'FINAL',
        action: { in: ['FAQ_ANSWER_PARTICIPATION', 'FAQ_ANSWER_SELECTED'] },
        OR: [
          { sourceType: 'FAQ_REQUEST', sourceId: question.id },
          { sourceType: 'FAQ_ANSWER', sourceId: { in: [a.id, b.id] } },
        ],
      },
    });
  expect((await earned()).map((row) => row.action)).toEqual(['FAQ_ANSWER_PARTICIPATION']);
  await havuz.selectHavuzAnswer(db, asker, { id: a.id }, t2);
  expect((await earned()).map((row) => row.action)).toEqual(['FAQ_ANSWER_SELECTED']);
  await havuz.selectHavuzAnswer(db, asker, { id: b.id }, t2);
  expect((await earned()).map((row) => row.action)).toEqual(['FAQ_ANSWER_SELECTED']);
  await havuz.deleteHavuzAnswer(db, author, { id: b.id }, t2);
  expect((await earned()).map((row) => row.action)).toEqual(['FAQ_ANSWER_PARTICIPATION']);
});

it('anonim SSS arşivi bölüm bilgisini veya bölüm filtresiyle çıkarımı açmaz', async () => {
  const inst = await createInstitution(db);
  const user = await createUser(db);
  await addMembership(db, {
    userId: user,
    departmentId: inst.deptA2,
    role: 'STUDENT',
    entryYear: 2024,
  });
  await grantRequiredConsents(db, user);
  const time = new Date('2042-01-01T00:00:00Z');
  const archived = await db.havuzQuestion.create({
    data: {
      departmentIdAtWrite: inst.deptA1,
      text: 'Arşivdeki anonim soru hangisi?',
      status: 'PUBLISHED',
      isArchive: true,
      visibleAt: time,
      publishedAt: time,
    },
  });
  await db.havuzAnswer.create({
    data: {
      questionId: archived.id,
      departmentIdAtWrite: inst.deptA1,
      text: 'Bu cevap anonim arşivden geliyor.',
      status: 'PUBLISHED',
      isArchive: true,
      visibleAt: time,
      publishedAt: time,
      isSelected: true,
    },
  });
  const detail = await havuz.getHavuzQuestion(db, user, { id: archived.id }, time);
  expect(detail).toMatchObject({
    authorName: null,
    authorRole: null,
    departmentName: null,
    isArchive: true,
  });
  expect(detail.answers[0]).toMatchObject({
    authorName: null,
    authorRole: null,
    departmentName: null,
    isArchive: true,
  });
  expect(
    (await havuz.searchHavuz(db, user, {}, time)).items.some((item) => item.id === archived.id),
  ).toBe(true);
  expect(
    (await havuz.searchHavuz(db, user, { departmentId: inst.deptA1 }, time)).items.some(
      (item) => item.id === archived.id,
    ),
  ).toBe(false);
});

it('Havuz cevap bildirimi kapalı SSS tercihine uyar', async () => {
  const inst = await createInstitution(db);
  const asker = await createUser(db);
  const author = await createUser(db);
  for (const userId of [asker, author]) {
    await addMembership(db, {
      userId,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      entryYear: 2024,
    });
    await grantRequiredConsents(db, userId);
  }
  await db.notificationPreference.create({ data: { userId: asker, type: 'FAQ', enabled: false } });
  const t0 = new Date('2043-01-01T00:00:00Z');
  const t1 = new Date(t0.getTime() + 16 * 60_000);
  const t2 = new Date(t1.getTime() + 16 * 60_000);
  const question = await havuz.createHavuzQuestion(
    db,
    asker,
    { text: 'Kütüphane nerede bulunuyor?', category: 'CAMPUS' },
    t0,
  );
  await publishDueHavuz(db, t1);
  await havuz.createHavuzAnswer(
    db,
    author,
    { questionId: question.id, text: 'Merkez binanın karşısında bulunuyor.' },
    t1,
  );
  await publishDueHavuz(db, t2);
  expect(await db.inAppNotification.count({ where: { userId: asker, kind: 'havuzAnswer' } })).toBe(
    0,
  );
});

it('düzenleme yalnız bekleme süresinde ve sahibi için açık, cevap sınırı yirmidir', async () => {
  const inst = await createInstitution(db);
  const asker = await createUser(db);
  const author = await createUser(db);
  for (const userId of [asker, author]) {
    await addMembership(db, {
      userId,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      entryYear: 2024,
    });
    await grantRequiredConsents(db, userId);
  }
  const t0 = new Date('2044-01-01T00:00:00Z');
  const t1 = new Date(t0.getTime() + 16 * 60_000);
  const question = await havuz.createHavuzQuestion(
    db,
    asker,
    { text: 'Yeni öğrenci kulüpleri nerede?', category: 'CAMPUS' },
    t0,
  );
  expect(
    await code(
      havuz.updateHavuzQuestion(
        db,
        author,
        { id: question.id, text: 'Başkasının sorusu değiştiriliyor.', category: 'OTHER' },
        t0,
      ),
    ),
  ).toBe('RESOURCE_NOT_FOUND');
  await havuz.updateHavuzQuestion(
    db,
    asker,
    { id: question.id, text: 'Öğrenci kulüpleri nerede bulunuyor?', category: 'CAMPUS' },
    t0,
  );
  await publishDueHavuz(db, t1);
  expect(
    await code(
      havuz.updateHavuzQuestion(
        db,
        asker,
        { id: question.id, text: 'Yayınlandıktan sonra değişiklik.', category: 'OTHER' },
        t1,
      ),
    ),
  ).toBe('RESOURCE_NOT_FOUND');
  for (let i = 0; i < 20; i++)
    await havuz.createHavuzAnswer(
      db,
      author,
      { questionId: question.id, text: `Öğrenci kulübü hakkında cevap numara ${i}` },
      t1,
    );
  expect(
    await code(
      havuz.createHavuzAnswer(
        db,
        author,
        { questionId: question.id, text: 'Bu cevap günlük sınırı aşar.' },
        t1,
      ),
    ),
  ).toBe('RATE_LIMITED');
});
