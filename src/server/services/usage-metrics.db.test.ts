import { randomUUID } from 'node:crypto';

import ExcelJS from 'exceljs';
import { afterAll, describe, expect, it } from 'vitest';

import { EVENT_TYPES, USAGE_EXPORT_SHEETS, type EventType } from '@/contracts/metrics';
import { isCodedError } from '@/lib/errors';
import { createTestPrisma } from '@/test/db';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
  type Institution,
} from '@/test/fixtures';

import { deleteAccount } from './accountDeletion';
import {
  detachOldEvents,
  emitEvent,
  emitProfileThresholds,
  recordEvent,
  settleEvents,
  type EventDb,
} from './event';
import { respondMessageRequest, startConversation } from './messaging';
import { exportUsageMetrics, getUsageMetrics } from './usage-metrics';

const db = createTestPrisma();
const deps = { db };
afterAll(() => db.$disconnect());

// Her test kendi kurumunu açar; olaylar sabit, geleceğe dönük bir pencerede (başka testlerin olayları karışmaz).
const FROM = new Date('2031-03-01T00:00:00Z');
const TO = new Date('2031-04-01T00:00:00Z');
const IN = new Date('2031-03-10T10:00:00Z');
const range = { from: FROM, to: TO };

async function expectCode(promise: Promise<unknown>, code: string) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(isCodedError(error), `kodlu hata bekleniyordu (${code}); gelen: ${String(error)}`).toBe(
    true,
  );
  expect(isCodedError(error) && error.code).toBe(code);
}

async function member(
  departmentId: string,
  role: 'STUDENT' | 'ALUMNI' | 'ACADEMIC' = 'STUDENT',
  extra: { name?: string } = {},
) {
  const userId = await createUser(db, extra);
  await addMembership(db, {
    userId,
    departmentId,
    role,
    ...(role === 'ALUMNI'
      ? { graduationYear: 2021 }
      : role === 'STUDENT'
        ? { entryYear: 2024 }
        : {}),
  });
  return userId;
}
async function adminOf(
  scope: 'DEPARTMENT' | 'FACULTY' | 'SYSTEM',
  institution: Institution,
  departmentId = institution.deptA1,
) {
  const userId = await member(departmentId, 'ACADEMIC');
  await addGrant(db, {
    userId,
    scope,
    ...(scope === 'DEPARTMENT' ? { departmentId } : {}),
    ...(scope === 'FACULTY' ? { facultyId: institution.facultyA } : {}),
  });
  await grantRequiredConsents(db, userId);
  return userId;
}

type Seed = {
  type: EventType;
  userId?: string | null;
  role?: 'STUDENT' | 'ALUMNI' | 'ACADEMIC' | null;
  departmentId?: string | null;
  at?: Date;
  props?: object;
};
const seed = (events: Seed[]) =>
  db.event.createMany({
    data: events.map((event) => ({
      type: event.type,
      userId: event.userId ?? null,
      role: event.role ?? null,
      departmentId: event.departmentId ?? null,
      createdAt: event.at ?? IN,
      props: event.props ?? {},
    })),
  });
/** Aynı bölüm+rolden `count` ayrı kullanıcı, her biri `each` olay. */
async function crowd(
  departmentId: string,
  role: 'STUDENT' | 'ALUMNI' | 'ACADEMIC',
  type: EventType,
  count: number,
  each = 1,
  at = IN,
) {
  const users: string[] = [];
  for (let index = 0; index < count; index += 1) users.push(await member(departmentId, role));
  await seed(
    users.flatMap((userId) =>
      Array.from({ length: each }, () => ({ type, userId, role, departmentId, at })),
    ),
  );
  return users;
}
const cell = (
  metrics: Awaited<ReturnType<typeof getUsageMetrics>>,
  type: EventType,
  role: string | null,
  departmentId: string | null,
) =>
  metrics.cells.find((c) => c.type === type && c.role === role && c.departmentId === departmentId);
const total = (metrics: Awaited<ReturnType<typeof getUsageMetrics>>, type: EventType) =>
  metrics.totalsByType.find((t) => t.type === type)!.events;

// =============================================================================================
describe('olay yazımı', () => {
  it('rol ve bölüm olay anındaki birincil doğrulanmış üyelikten gelir (akademisyen > mezun > öğrenci)', async () => {
    const inst = await createInstitution(db);
    const userId = await member(inst.deptA1, 'STUDENT');
    await addMembership(db, {
      userId,
      departmentId: inst.deptA2,
      role: 'ALUMNI',
      graduationYear: 2022,
    });
    await recordEvent(db, userId, { type: 'LOGIN', props: { method: 'EMAIL_LINK' } });
    const row = await db.event.findFirstOrThrow({ where: { userId } });
    expect(row).toMatchObject({
      type: 'LOGIN',
      role: 'ALUMNI',
      departmentId: inst.deptA2,
      props: { method: 'EMAIL_LINK' },
    });
  });

  it('doğrulanmamış/kapanmış üyelikle ve üyeliksiz kullanıcıda rol ve bölüm boştur (olay yine yazılır)', async () => {
    const inst = await createInstitution(db);
    const pending = await createUser(db);
    await addMembership(db, {
      userId: pending,
      departmentId: inst.deptA1,
      role: 'STUDENT',
      status: 'PENDING',
      entryYear: 2024,
    });
    const none = await createUser(db);
    for (const userId of [pending, none]) {
      await recordEvent(db, userId, { type: 'CV_UPLOADED', props: {} });
      expect(await db.event.findFirstOrThrow({ where: { userId } })).toMatchObject({
        role: null,
        departmentId: null,
      });
    }
    await recordEvent(db, null, { type: 'SEARCH', props: { filters: ['q'], results: 'NONE' } });
  });

  it('rol sonradan değişse de geçmiş olay eski anlık görüntüyü korur', async () => {
    const inst = await createInstitution(db);
    const userId = await member(inst.deptA1, 'STUDENT');
    await recordEvent(db, userId, { type: 'MENTOR_VIEWED', props: {} });
    await db.membership.updateMany({ where: { userId }, data: { endedAt: new Date() } });
    await addMembership(db, {
      userId,
      departmentId: inst.deptA2,
      role: 'ALUMNI',
      graduationYear: 2023,
    });
    await recordEvent(db, userId, { type: 'MENTOR_VIEWED', props: {} });
    const rows = await db.event.findMany({ where: { userId }, orderBy: { id: 'asc' } });
    expect(rows.map((r) => [r.role, r.departmentId])).toEqual([
      ['STUDENT', inst.deptA1],
      ['ALUMNI', inst.deptA2],
    ]);
  });

  it('KİŞİSEL VERİ içeren props yazılmaz: e-posta, telefon, ad, serbest metin (şema reddeder, satır oluşmaz)', async () => {
    const inst = await createInstitution(db);
    const userId = await member(inst.deptA1);
    const email = `${randomUUID()}@gizli.test`;
    const attempts = [
      { type: 'LOGIN', props: { method: 'EMAIL_LINK', email } },
      { type: 'SEARCH', props: { filters: ['q'], results: 'FEW', query: 'veri analisti' } },
      { type: 'CV_APPLIED', props: { created: 1, updated: 0, name: 'Ayşe Yılmaz' } },
      { type: 'CONTACT_REQUESTED', props: { fieldCount: 2, phone: '05321234567' } },
      { type: 'LOGIN', props: { method: email } },
    ] as never[];
    for (const attempt of attempts)
      await expect(recordEvent(db, userId, attempt)).rejects.toThrow();
    expect(await db.event.count({ where: { userId } })).toBe(0);
  });

  it('veritabanı CHECK ek ağı: doğrudan ekleme ile e-posta/uzun rakam dizisi/nesne olmayan props reddedilir', async () => {
    const bad: unknown[] = [
      { x: 'a@b.co' },
      { x: '05321234567' },
      { x: 'y'.repeat(600) },
      [1, 2],
      'metin',
    ];
    for (const props of bad) {
      await expect(
        db.event.create({ data: { type: 'LOGIN', props: props as never } }),
      ).rejects.toThrow(/Event_props_check/);
    }
    await expect(
      db.event.create({ data: { type: 'LOGIN', props: { method: 'LINKEDIN' } } }),
    ).resolves.toBeTruthy();
  });

  it('emitEvent: beklemez, hata fırlatmaz, kullanıcı akışını bozmaz (bozuk veritabanında da)', async () => {
    const broken = {
      event: {
        create: async () => {
          throw new Error('veritabanı kapalı');
        },
      },
      membership: {
        findMany: async () => {
          throw new Error('veritabanı kapalı');
        },
      },
    } as unknown as EventDb;
    const userId = await member((await createInstitution(db)).deptA1);
    expect(() =>
      emitEvent(broken, userId, { type: 'LOGIN', props: { method: 'EMAIL_LINK' } }),
    ).not.toThrow();
    expect(() =>
      emitEvent(broken, userId, { type: 'LOGIN', props: { method: 'x' } } as never),
    ).not.toThrow();
    expect(() => emitProfileThresholds(broken, userId, 0, 100)).not.toThrow();
    await expect(settleEvents()).resolves.toBeUndefined();
    emitEvent(db, userId, { type: 'FAQ_REQUESTED', props: {} });
    await settleEvents();
    expect(await db.event.count({ where: { userId, type: 'FAQ_REQUESTED' } })).toBe(1);
  });
});

describe('profil eşiği olayı', () => {
  it('yukarı yönlü geçişte eşik başına BİR kez; aşağı yönde ve aynı seviyede yok; tekrar çağrı çift üretmez', async () => {
    const userId = await member((await createInstitution(db)).deptA1);
    const thresholds = async () =>
      (await db.event.findMany({ where: { userId, type: 'PROFILE_THRESHOLD' } }))
        .map((e) => (e.props as { threshold: number }).threshold)
        .sort((a, b) => a - b);
    emitProfileThresholds(db, userId, 0, 40);
    await settleEvents();
    expect(await thresholds()).toEqual([]);
    emitProfileThresholds(db, userId, 40, 85);
    await settleEvents();
    expect(await thresholds()).toEqual([50, 80]);
    emitProfileThresholds(db, userId, 40, 85);
    emitProfileThresholds(db, userId, 85, 60);
    emitProfileThresholds(db, userId, 60, 85);
    await settleEvents();
    expect(await thresholds()).toEqual([50, 80]);
    emitProfileThresholds(db, userId, 85, 100);
    await settleEvents();
    expect(await thresholds()).toEqual([50, 80, 100]);
  });
});

describe('saklama ve hesap silme', () => {
  it('24 aydan eski olay kullanıcıdan kopar, sayı kalır; yenisi dokunulmaz; tekrar çalıştırmak etkisiz', async () => {
    const inst = await createInstitution(db);
    const userId = await member(inst.deptA1);
    const now = new Date('2033-01-15T00:00:00Z');
    await seed([
      {
        type: 'LOGIN',
        userId,
        departmentId: inst.deptA1,
        role: 'STUDENT',
        at: new Date('2030-12-31T00:00:00Z'),
      }, // 24 aydan eski
      {
        type: 'LOGIN',
        userId,
        departmentId: inst.deptA1,
        role: 'STUDENT',
        at: new Date('2031-01-10T00:00:00Z'),
      }, // eski (> 24 ay)
      {
        type: 'LOGIN',
        userId,
        departmentId: inst.deptA1,
        role: 'STUDENT',
        at: new Date('2031-09-01T00:00:00Z'),
      }, // 16 aylık: 24 ay dolmadı, bağ KALIR
      {
        type: 'LOGIN',
        userId,
        departmentId: inst.deptA1,
        role: 'STUDENT',
        at: new Date('2032-12-01T00:00:00Z'),
      }, // yeni
    ]);
    expect(await detachOldEvents(db, now)).toBeGreaterThanOrEqual(2);
    const rows = await db.event.findMany({
      where: { departmentId: inst.deptA1 },
      orderBy: { createdAt: 'asc' },
    });
    expect(rows.map((r) => r.userId)).toEqual([null, null, userId, userId]);
    expect(rows).toHaveLength(4);
    expect(await detachOldEvents(db, now)).toBe(0);
  });

  it('hesap silinince olaylar kullanıcıdan hemen kopar; satırlar (sayılar) kalır', async () => {
    const inst = await createInstitution(db);
    const userId = await member(inst.deptA1);
    await seed([
      { type: 'LOGIN', userId, departmentId: inst.deptA1, role: 'STUDENT' },
      {
        type: 'SEARCH',
        userId,
        departmentId: inst.deptA1,
        role: 'STUDENT',
        props: { filters: ['q'], results: 'FEW' },
      },
    ]);
    const email = (await db.user.findUniqueOrThrow({ where: { id: userId } })).email;
    await deleteAccount(
      db,
      userId,
      { publishedContent: 'DELETE', confirmEmail: email },
      { removeStoredFiles: async () => undefined },
    );
    const rows = await db.event.findMany({ where: { departmentId: inst.deptA1 } });
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.userId === null)).toBe(true);
  });
});

// =============================================================================================
describe('getUsageMetrics — kapsam ve sayılar', () => {
  it('seed edilenle ELLE SAYILAN aynıdır (tür toplamı, hücre olay ve kullanıcı sayısı)', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    const students = await crowd(inst.deptA1, 'STUDENT', 'LOGIN', 4, 3); // 12 olay, 4 kullanıcı
    await crowd(inst.deptA1, 'ALUMNI', 'LOGIN', 3, 2); // 6 olay, 3 kullanıcı
    await crowd(inst.deptA1, 'STUDENT', 'SEARCH', 5, 1); // 5 olay
    const metrics = await getUsageMetrics(deps, admin, range);
    expect(total(metrics, 'LOGIN')).toBe(18);
    expect(total(metrics, 'SEARCH')).toBe(5);
    expect(total(metrics, 'CV_APPLIED')).toBe(0);
    expect(cell(metrics, 'LOGIN', 'STUDENT', inst.deptA1)).toMatchObject({
      kind: 'NAMED',
      events: 12,
      users: 4,
      departmentName: 'Bölüm A1',
    });
    expect(cell(metrics, 'LOGIN', 'ALUMNI', inst.deptA1)).toMatchObject({ events: 6, users: 3 });
    expect(cell(metrics, 'SEARCH', 'STUDENT', inst.deptA1)).toMatchObject({ events: 5, users: 5 });
    expect(metrics.activeUsers).toBe(4 + 3 + 5 + 0); // students(4) + alumni(3) + 5 farklı arayan; students LOGIN'dekilerle kesişmez
    void students;
    expect(metrics.minGroupSize).toBe(3);
    expect(metrics.totalsByType.map((t) => t.type)).toEqual([...EVENT_TYPES]);
  });

  it('yönetici yalnız kendi bölümünü görür; kapsam dışı bölüm/fakülte süzgeci boş verir; fakülte yöneticisi iki bölümü; sistem yöneticisi hepsini', async () => {
    const inst = await createInstitution(db);
    const deptAdmin = await adminOf('DEPARTMENT', inst);
    const facultyAdmin = await adminOf('FACULTY', inst);
    const system = await adminOf('SYSTEM', inst);
    await crowd(inst.deptA1, 'STUDENT', 'LOGIN', 3);
    await crowd(inst.deptA2, 'STUDENT', 'LOGIN', 4);
    await crowd(inst.deptB1, 'STUDENT', 'LOGIN', 5);
    await seed([{ type: 'LOGIN' }, { type: 'LOGIN' }]); // bölümsüz olaylar

    const dept = await getUsageMetrics(deps, deptAdmin, range);
    expect(dept.cells.every((c) => c.departmentId === inst.deptA1)).toBe(true);
    expect(total(dept, 'LOGIN')).toBe(3);
    for (const filter of [
      { departmentId: inst.deptB1 },
      { departmentId: inst.deptA2 },
      { facultyId: inst.facultyB },
    ]) {
      const empty = await getUsageMetrics(deps, deptAdmin, { ...range, ...filter });
      expect(total(empty, 'LOGIN')).toBe(0);
      expect(empty.cells).toEqual([]);
      expect(empty.activeUsers).toBeNull();
    }
    const faculty = await getUsageMetrics(deps, facultyAdmin, range);
    expect(total(faculty, 'LOGIN')).toBe(7);
    expect(new Set(faculty.cells.map((c) => c.departmentId))).toEqual(
      new Set([inst.deptA1, inst.deptA2]),
    );
    expect(
      total(
        await getUsageMetrics(deps, facultyAdmin, { ...range, facultyId: inst.facultyB }),
        'LOGIN',
      ),
    ).toBe(0);
    expect(
      total(
        await getUsageMetrics(deps, facultyAdmin, { ...range, departmentId: inst.deptA2 }),
        'LOGIN',
      ),
    ).toBe(4);
    // Sistem kapsamındaki görünür hücreler gelir; küçük bölümsüz hücre toplamdan çıkarılamaz.
    const all = await getUsageMetrics(deps, system, range);
    expect(all.cells.some((cell) => cell.departmentId === inst.deptB1)).toBe(true);
    expect(
      total(await getUsageMetrics(deps, system, { ...range, departmentId: inst.deptB1 }), 'LOGIN'),
    ).toBe(5);
    expect(
      total(await getUsageMetrics(deps, system, { ...range, facultyId: inst.facultyA }), 'LOGIN'),
    ).toBe(7);
  });

  it('tarih aralığı yarı açık [from, to); tür süzgeci yalnız istenen türleri döner', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    const users = await crowd(inst.deptA1, 'STUDENT', 'LOGIN', 3, 1, FROM); // from'da: dahil
    await seed(
      users.map((userId) => ({
        type: 'LOGIN' as const,
        userId,
        role: 'STUDENT' as const,
        departmentId: inst.deptA1,
        at: TO,
      })),
    ); // to'da: hariç
    await seed(
      users.map((userId) => ({
        type: 'LOGIN' as const,
        userId,
        role: 'STUDENT' as const,
        departmentId: inst.deptA1,
        at: new Date(FROM.getTime() - 1),
      })),
    ); // öncesi
    await crowd(inst.deptA1, 'STUDENT', 'SEARCH', 3);
    const metrics = await getUsageMetrics(deps, admin, range);
    expect(total(metrics, 'LOGIN')).toBe(3);
    const onlySearch = await getUsageMetrics(deps, admin, { ...range, types: ['SEARCH'] });
    expect(onlySearch.totalsByType).toEqual([{ type: 'SEARCH', events: 3 }]);
    expect(onlySearch.cells.every((c) => c.type === 'SEARCH')).toBe(true);
  });

  it('KÜÇÜK HÜCRE BASTIRMA: 3’ten az kullanıcılı hücreler tür başına OTHER’da birleşir; OTHER da 3’ün altındaysa gizlenir', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('FACULTY', inst);
    await crowd(inst.deptA1, 'STUDENT', 'LOGIN', 5);
    await crowd(inst.deptA1, 'ALUMNI', 'LOGIN', 2); // küçük
    await crowd(inst.deptA2, 'STUDENT', 'LOGIN', 1); // küçük → OTHER = 3 kullanıcı
    await crowd(inst.deptA1, 'ACADEMIC', 'SEARCH', 2); // yalnız küçük
    await crowd(inst.deptA2, 'STUDENT', 'SEARCH', 1); // OTHER toplamı 3 → görünür
    await crowd(inst.deptA1, 'ALUMNI', 'CV_APPLIED', 2); // OTHER 2 kullanıcı → gizli
    const metrics = await getUsageMetrics(deps, admin, range);
    expect(
      metrics.cells.filter((c) => c.type === 'LOGIN').map((c) => [c.kind, c.role, c.users]),
    ).toEqual([
      ['NAMED', 'STUDENT', 5],
      ['OTHER', null, 3],
    ]);
    expect(metrics.cells.find((c) => c.type === 'LOGIN' && c.kind === 'OTHER')).toMatchObject({
      departmentId: null,
      departmentName: null,
      events: 3,
    });
    expect(metrics.cells.filter((c) => c.type === 'SEARCH').map((c) => c.kind)).toEqual(['OTHER']);
    expect(metrics.cells.filter((c) => c.type === 'CV_APPLIED')).toEqual([]);
    // Bastırılan hücrenin kimliği yanıtta yok
    expect(JSON.stringify(metrics)).not.toContain('"ACADEMIC"');
    for (const c of metrics.cells) expect(c.users).toBeGreaterThanOrEqual(3);
    // Bastırılan küçük hücre toplamdan da çıkarılamaz.
    expect(total(metrics, 'CV_APPLIED')).toBeNull();
  });

  it('etkin kullanıcı sayısı 3’ün altındaysa null; bağı kopmuş (userId null) olaylar kullanıcı sayısına girmez', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    await crowd(inst.deptA1, 'STUDENT', 'LOGIN', 2);
    expect((await getUsageMetrics(deps, admin, range)).activeUsers).toBeNull();
    await seed(
      Array.from({ length: 10 }, () => ({
        type: 'LOGIN' as const,
        role: 'STUDENT' as const,
        departmentId: inst.deptA1,
      })),
    );
    const metrics = await getUsageMetrics(deps, admin, range);
    expect(metrics.activeUsers).toBeNull();
    expect(total(metrics, 'LOGIN')).toBeNull();
    expect(metrics.cells).toEqual([]); // 2 kullanıcı eşiğin altında, OTHER da 2
  });

  it('yanıtta kullanıcı kimliği, e-posta, ad yok', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    const users = await crowd(inst.deptA1, 'STUDENT', 'LOGIN', 4);
    const emails = (
      await db.user.findMany({ where: { id: { in: users } }, select: { email: true } })
    ).map((u) => u.email);
    const text = JSON.stringify(await getUsageMetrics(deps, admin, range));
    for (const secret of [...users, ...emails, 'Test Kullanıcı'])
      expect(text).not.toContain(secret);
  });

  it('yetki: yönetici olmayan, askıdaki ve doğrulanmamış kullanıcı hiçbir şey göremez; geçersiz aralık reddedilir', async () => {
    const inst = await createInstitution(db);
    await expectCode(getUsageMetrics(deps, await member(inst.deptA1), range), 'AUTH_FORBIDDEN');
    await expectCode(getUsageMetrics(deps, randomUUID(), range), 'AUTH_UNAUTHENTICATED');
    const suspended = await adminOf('DEPARTMENT', inst);
    await db.user.update({ where: { id: suspended }, data: { banned: true } });
    await expectCode(getUsageMetrics(deps, suspended, range), 'AUTH_ACCOUNT_SUSPENDED');
    const unverified = await createUser(db);
    await addMembership(db, {
      userId: unverified,
      departmentId: inst.deptA1,
      role: 'ACADEMIC',
      status: 'PENDING',
    });
    await addGrant(db, { userId: unverified, scope: 'DEPARTMENT', departmentId: inst.deptA1 });
    await expectCode(getUsageMetrics(deps, unverified, range), 'AUTH_NOT_VERIFIED');
    const admin = await adminOf('DEPARTMENT', inst);
    await expect(getUsageMetrics(deps, admin, { from: TO, to: FROM })).rejects.toThrow();
    await expect(
      getUsageMetrics(deps, admin, {
        ...range,
        departmentId: inst.deptA1,
        facultyId: inst.facultyA,
      }),
    ).rejects.toThrow();
  });
});

// =============================================================================================
describe('Excel toplu aktarım', () => {
  async function read(bytes: Uint8Array) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
    return workbook;
  }

  it('sayfalar sözleşmeye uyar, Türkçe karakterler korunur, yalnız kapsamdaki sayılar ve bastırma uygulanır', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    await crowd(inst.deptA1, 'STUDENT', 'LOGIN', 4, 2);
    await crowd(inst.deptA1, 'ALUMNI', 'MENTOR_VIEWED', 2);
    await crowd(inst.deptB1, 'STUDENT', 'LOGIN', 9); // kapsam dışı
    const result = await exportUsageMetrics(deps, admin, range);
    expect(result.fileName).toBe('kullanim-metrikleri.xlsx');
    expect(Array.from(result.bytes.slice(0, 2))).toEqual([0x50, 0x4b]);
    const workbook = await read(result.bytes);
    expect(workbook.worksheets.map((s) => s.name)).toEqual(USAGE_EXPORT_SHEETS.map((s) => s.name));
    for (const definition of USAGE_EXPORT_SHEETS) {
      expect(
        (workbook.getWorksheet(definition.name)!.getRow(1).values as unknown[]).slice(1),
      ).toEqual([...definition.columns]);
    }
    const byType = new Map(
      (workbook.getWorksheet('Olay türü')!.getSheetValues() as unknown[][])
        .filter(Array.isArray)
        .map((row) => [row[1] as string, row[2]]),
    );
    expect(byType.get('Giriş')).toBe(8);
    expect(byType.get('Mentor profili görüntülendi')).toBe('Gizli');
    const detail = (workbook.getWorksheet('Rol ve bölüm')!.getSheetValues() as unknown[][])
      .filter(Array.isArray)
      .slice(1);
    expect(detail).toHaveLength(1); // yalnız 4 kullanıcılı hücre; 2 kullanıcılı mezun hücresi gizli
    expect(detail[0]!.slice(1)).toEqual(['Giriş', 'Öğrenci', 'Bölüm A1', 8, 4]);
    const summary = new Map(
      (workbook.getWorksheet('Özet')!.getSheetValues() as unknown[][])
        .filter(Array.isArray)
        .map((row) => [row[1] as string, row[2]]),
    );
    expect(summary.get('Kapsam')).toBe('1 bölüm');
    // 6 toplam - görünür 4 = gizli 2 çıkarılmamalı.
    expect(summary.get('Etkin kullanıcı sayısı')).toBe('Gizli');
  });

  it('dosyada kişi satırı, e-posta, ad ya da kimlik yok', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    const users = await crowd(inst.deptA1, 'STUDENT', 'LOGIN', 5);
    const emails = (
      await db.user.findMany({ where: { id: { in: users } }, select: { email: true } })
    ).map((u) => u.email);
    const { bytes } = await exportUsageMetrics(deps, admin, range);
    const workbook = await read(bytes);
    const cells: string[] = [];
    workbook.eachSheet((sheet) =>
      sheet.eachRow((row) => row.eachCell((c) => cells.push(String(c.value)))),
    );
    const text = cells.join('\n') + Buffer.from(bytes).toString('latin1');
    for (const secret of [...users, ...emails, 'Test Kullanıcı'])
      expect(text).not.toContain(secret);
    expect(cells.join('\n')).not.toMatch(/@/);
  });

  it('her dışa aktarma DATA_EXPORT kaydı yazar (hedef USAGE_METRICS, yalnız kapsam sayısı ve gün)', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    await exportUsageMetrics(deps, admin, { ...range, departmentId: inst.deptA1 });
    const log = await db.adminAuditLog.findFirstOrThrow({
      where: { actorId: admin, action: 'DATA_EXPORT' },
    });
    expect(log).toMatchObject({
      targetType: 'USAGE_METRICS',
      targetId: inst.deptA1,
      metadata: { scopeDepartmentCount: 1, rangeDays: 31 },
    });
  });

  it('yetkisiz çağrı dosya üretmez ve kayıt yazmaz; saatte 10 sınırı', async () => {
    const inst = await createInstitution(db);
    const plain = await member(inst.deptA1);
    await expectCode(exportUsageMetrics(deps, plain, range), 'AUTH_FORBIDDEN');
    expect(await db.adminAuditLog.count({ where: { actorId: plain } })).toBe(0);
    const admin = await adminOf('DEPARTMENT', inst);
    const at = new Date('2031-05-05T10:00:00Z');
    for (let index = 0; index < 10; index += 1)
      await exportUsageMetrics({ db, now: () => at }, admin, range);
    await expectCode(exportUsageMetrics({ db, now: () => at }, admin, range), 'RATE_LIMITED');
    expect(await db.adminAuditLog.count({ where: { actorId: admin, action: 'DATA_EXPORT' } })).toBe(
      10,
    );
  });
});

describe('özellik kullanım toplamları', () => {
  const visibleAt = new Date(IN.getTime() + 15 * 60_000);
  const now = () => TO;
  const featureTotals = async (
    admin: string,
    filters: Partial<Parameters<typeof getUsageMetrics>[2]> = {},
  ) => (await getUsageMetrics({ db, now }, admin, { ...range, ...filters })).featureTotals;

  function question(authorId: string, departmentIdAtWrite: string, createdAt = IN) {
    return db.havuzQuestion.create({
      data: {
        authorId,
        departmentIdAtWrite,
        text: 'Sentetik soru içeriği',
        status: 'PUBLISHED',
        publishedAt: visibleAt,
        visibleAt: new Date(createdAt.getTime() + 15 * 60_000),
        createdAt,
      },
    });
  }

  it('özelliklerin sayıları doğru, Excel aynı sayıları ve yalnız toplu veriyi verir', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    const departmentId = inst.deptA1;
    const company = await db.company.create({
      data: { name: 'Sentetik firma', normalizedName: randomUUID() },
    });
    for (const ratingHalf of [7, 8, 9]) {
      const student = await member(departmentId);
      const mentor = await member(departmentId);
      const other = await member(departmentId);
      const { id: questionId } = await question(student, departmentId);
      await db.havuzAnswer.createMany({
        data: [mentor, other].map((authorId) => ({
          authorId,
          questionId,
          departmentIdAtWrite: departmentId,
          text: 'Sentetik cevap içeriği',
          status: 'PUBLISHED',
          isSelected: authorId === mentor,
          visibleAt,
          publishedAt: visibleAt,
          createdAt: IN,
        })),
      });

      for (const [target, status] of [
        [mentor, 'ACCEPTED'],
        [other, 'DECLINED'],
      ] as const) {
        const c = await db.conversation.create({
          data: {
            pairKey: [student, target].sort().join(':'),
            initiatorId: student,
            status,
            createdAt: IN,
            decidedAt: visibleAt,
            members: { create: [{ userId: student }, { userId: target }] },
          },
        });
        if (status === 'ACCEPTED') {
          await db.message.createMany({
            data: [
              { position: 1, body: 'Sentetik mesaj içeriği', deletedAt: null },
              { position: 2, body: null, deletedAt: IN },
            ].map((message) => ({
              ...message,
              conversationId: c.id,
              senderId: student,
              createdAt: visibleAt,
            })),
          });
        }
      }

      for (const status of ['PENDING', 'VERIFIED', 'REJECTED'] as const) {
        const userId = await createUser(db);
        const account = await db.companyAccount.create({
          data: {
            userId,
            companyId: company.id,
            departmentId,
            contactTitle: 'Sentetik yetkili',
            status,
            createdAt: IN,
            reviewedById: status === 'PENDING' ? null : admin,
            reviewedAt: status === 'PENDING' ? null : visibleAt,
            rejectReason: status === 'REJECTED' ? 'Sentetik ret gerekçesi' : null,
          },
        });
        if (status !== 'VERIFIED') continue;
        await db.contactRequest.create({
          data: {
            requesterCompanyId: account.id,
            requesterId: userId,
            targetId: student,
            fields: ['EMAIL'],
            createdAt: IN,
          },
        });
        const posting = {
          departmentIdAtWrite: departmentId,
          title: 'Sentetik ilan',
          organizationName: 'Sentetik firma',
          description: 'Bu örnek ilan metni metrik testine aittir.',
          isRemote: true,
          deadlineOn: TO,
          status: 'PUBLISHED',
          createdAt: IN,
          submittedAt: IN,
          moderatedById: admin,
          moderatedAt: IN,
          publishedAt: IN,
        } as const;
        await db.jobPosting.createMany({
          data: [
            { ...posting, authorId: student, applyMethod: 'CONTACT_REQUEST' },
            {
              ...posting,
              authorId: mentor,
              applyMethod: 'URL',
              applyUrl: 'https://example.invalid/ilan',
            },
            {
              ...posting,
              authorId: userId,
              companyId: company.id,
              companyAccountId: account.id,
              applyMethod: 'URL',
              applyUrl: 'https://example.invalid/firma-ilani',
            },
          ],
        });
      }

      const appointment = await db.appointment.create({
        data: {
          mentorId: mentor,
          menteeId: student,
          startsAt: IN,
          endsAt: visibleAt,
          expiresAt: IN,
          decidedAt: IN,
          status: 'COMPLETED',
          mode: 'ONLINE',
        },
      });
      await db.sessionFeedback.create({
        data: {
          appointmentId: appointment.id,
          authorId: student,
          happened: true,
          ratingHalf,
          createdAt: new Date(visibleAt.getTime() + 3600_000),
          note: 'Sentetik geri bildirim içeriği',
        },
      });
    }

    const report = await getUsageMetrics({ db, now }, admin, range);
    expect(report.featureTotals).toEqual({
      havuzQuestions: 3,
      havuzAnswers: 6,
      havuzSelectedAnswers: 3,
      messageRequests: 6,
      messageRequestsAccepted: 3,
      messageRequestsDeclined: 3,
      appointmentConversations: 0,
      activeConversations: 3,
      messages: 3,
      companyApplications: 9,
      companyApplicationsPending: 3,
      companyApplicationsApproved: 3,
      companyApplicationsRejected: 3,
      companyContactRequests: 3,
      companyExternalPostings: 3,
      studentMentorMeetings: 3,
      personalPostings: 3,
      externalPostings: 6,
      feedbackResponseRate: 0.5,
      feedbackAverageRating: 4,
    });
    expect(await featureTotals(admin, { types: ['LOGIN'] })).toBeNull();
    const { bytes } = await exportUsageMetrics({ db, now }, admin, range);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
    const summary = workbook.getWorksheet('Özet')!;
    const values = new Map<string, unknown>();
    summary.eachRow((row) => values.set(row.getCell(1).text, row.getCell(2).value));
    expect(values.get('Seçilen Havuz cevapları')).toBe(3);
    expect(values.get('Randevu sonrası açılan sohbet')).toBe(0);
    expect(values.get('Geri bildirim yanıt oranı')).toBe(0.5);
    expect(values.get('Ortalama geri bildirim puanı')).toBe(4);
    expect(JSON.stringify(summary.getSheetValues())).not.toMatch(/Sentetik|example\.invalid/);
  });

  it('randevulu açılışı istekten ayrı sayar ve kabul edilmiş gerçek isteği istek toplamına alır', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    const at = new Date();
    const dates = {
      from: new Date(at.getTime() - 3600_000),
      to: new Date(at.getTime() + 3600_000),
    };
    const senders: string[] = [];
    const addMember = async () => {
      const userId = await member(inst.deptA1);
      await grantRequiredConsents(db, userId);
      return userId;
    };
    for (let index = 0; index < 3; index++) {
      const student = await addMember();
      const mentor = await addMember();
      senders.push(student);
      await db.appointment.create({
        data: {
          mentorId: mentor,
          menteeId: student,
          startsAt: at,
          endsAt: new Date(at.getTime() + 30 * 60_000),
          expiresAt: at,
          decidedAt: at,
          status: 'CONFIRMED',
          mode: 'ONLINE',
        },
      });
      const direct = await startConversation(
        db,
        student,
        { targetUserId: mentor, body: 'Sentetik randevu mesajı' },
        at,
      );
      expect(direct.mode).toBe('DIRECT');
      const timing = await db.conversation.findUniqueOrThrow({
        where: { id: direct.conversationId },
        select: { createdAt: true, decidedAt: true },
      });
      expect(timing).toEqual({ createdAt: at, decidedAt: at });
      if (index === 0) {
        // Önceki sürümde DB'nin açılış saati, uygulamanın karar saatinden sonra yazılıyordu.
        await db.conversation.update({
          where: { id: direct.conversationId },
          data: { createdAt: new Date(at.getTime() + 1) },
        });
      }
    }
    expect(await featureTotals(admin, dates)).toMatchObject({
      appointmentConversations: 3,
      messageRequests: 0,
      messageRequestsAccepted: 0,
    });

    for (const student of senders) {
      const target = await addMember();
      const request = await startConversation(
        db,
        student,
        { targetUserId: target, body: 'Sentetik mesaj isteği' },
        at,
      );
      expect(request.mode).toBe('REQUEST');
      const { createdAt } = await db.conversation.findUniqueOrThrow({
        where: { id: request.conversationId },
        select: { createdAt: true },
      });
      await respondMessageRequest(
        db,
        target,
        { conversationId: request.conversationId, decision: 'ACCEPT' },
        new Date(createdAt.getTime() + 1000),
      );
    }
    expect(await featureTotals(admin, dates)).toMatchObject({
      appointmentConversations: 3,
      messageRequests: 3,
      messageRequestsAccepted: 3,
    });
  });

  it('öğrenci mentor mezun olduğunda tamamlanan görüşmeyi geçmiş dönemden çıkarmaz', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    const mentors = [];
    for (let index = 0; index < 3; index++) {
      const mentor = await member(inst.deptA1);
      const menteeId = await member(inst.deptA1);
      mentors.push(mentor);
      await db.appointment.create({
        data: {
          mentorId: mentor,
          menteeId,
          startsAt: IN,
          endsAt: visibleAt,
          expiresAt: IN,
          decidedAt: IN,
          status: 'COMPLETED',
          mode: 'ONLINE',
        },
      });
    }

    expect(await featureTotals(admin)).toMatchObject({ studentMentorMeetings: 3 });
    await db.membership.updateMany({
      where: { userId: { in: mentors }, role: 'STUDENT' },
      data: { endedAt: TO },
    });
    for (const mentor of mentors) {
      await addMembership(db, {
        userId: mentor,
        departmentId: inst.deptA1,
        role: 'ALUMNI',
        graduationYear: 2031,
        verifiedById: admin,
      });
    }
    expect(await featureTotals(admin)).toMatchObject({ studentMentorMeetings: 3 });
  });

  it('seçilen Havuz cevabı gizliyse cevap toplamını da gizler', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    const author = await member(inst.deptA1);
    const { id: questionId } = await question(author, inst.deptA1);
    for (let index = 0; index < 4; index++) {
      await db.havuzAnswer.create({
        data: {
          questionId,
          authorId: await member(inst.deptA1),
          departmentIdAtWrite: inst.deptA1,
          text: 'Sentetik cevap içeriği',
          status: 'PUBLISHED',
          isSelected: index === 0,
          visibleAt,
          publishedAt: visibleAt,
          createdAt: IN,
        },
      });
    }
    expect(await featureTotals(admin)).toMatchObject({
      havuzAnswers: null,
      havuzSelectedAnswers: null,
    });
  });

  it('yarı açık dönem, bölüm kapsamı, askı, silme ve küçük grup bastırması beraber uygulanır', async () => {
    const inst = await createInstitution(db);
    const admin = await adminOf('DEPARTMENT', inst);
    const system = await adminOf('SYSTEM', inst);
    const authors = await Promise.all(Array.from({ length: 3 }, () => member(inst.deptA1)));
    for (const author of authors) await question(author, inst.deptA1);
    const rejected = await question(authors[0]!, inst.deptA1);
    await db.havuzQuestion.update({ where: { id: rejected.id }, data: { status: 'REJECTED' } });
    const lateAuthor = await member(inst.deptA1);
    await db.havuzQuestion.create({
      data: {
        authorId: lateAuthor,
        departmentIdAtWrite: inst.deptA1,
        text: 'Bitiş sınırındaki soru',
        visibleAt: new Date(TO.getTime() + 15 * 60_000),
        createdAt: TO,
      },
    });
    const excluded = await member(inst.deptA1);
    const suspended = await member(inst.deptA1);
    const deleted = await member(inst.deptA1);
    await question(excluded, inst.deptA1).then(({ id }) =>
      db.havuzQuestion.update({ where: { id }, data: { status: 'DELETED' } }),
    );
    await question(suspended, inst.deptA1);
    await question(deleted, inst.deptA1);
    await db.user.update({ where: { id: suspended }, data: { banned: true } });
    await db.user.update({ where: { id: deleted }, data: { deletedAt: IN } });
    const outsider = await member(inst.deptB1);
    await question(outsider, inst.deptB1);
    await question(outsider, inst.deptB1);
    await question(outsider, inst.deptB1);

    expect(await featureTotals(admin)).toMatchObject({ havuzQuestions: 3 });
    expect(await featureTotals(admin, { departmentId: inst.deptB1 })).toMatchObject({
      havuzQuestions: 0,
    });
    expect(await featureTotals(system, { departmentId: inst.deptB1 })).toMatchObject({
      havuzQuestions: null,
    });
    expect(await featureTotals(system)).toMatchObject({ havuzQuestions: null });
  });
});
