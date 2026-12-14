import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestPrisma } from '@/test/db';
import { addMembership, createInstitution, createUser } from '@/test/fixtures';
const send = vi.hoisted(() =>
  vi.fn(async (item: { idempotencyKey: string; recipientUserId?: string; text: string }) => {
    void item;
    return { emailLogId: 'queued' };
  }),
);
vi.mock('./email', () => ({ enqueueEmail: send }));
import { scheduleFeedbackPrompts } from './feedback-task';
import { decorateEmail } from './email-presentation';
const db = createTestPrisma();
let appointmentId: string | undefined;
afterAll(() => db.$disconnect());
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('APP_ENV', 'test');
  vi.stubEnv('APP_URL', 'https://feedback.example.invalid');
  vi.stubEnv('DATABASE_URL', 'postgresql://test:test@localhost:5432/feedback_test');
});
afterEach(async () => {
  if (appointmentId) await db.appointment.deleteMany({ where: { id: appointmentId } });
  appointmentId = undefined;
  vi.unstubAllEnvs();
});
describe('form bildirim işi', () => {
  it('bir saat dolmadan göndermez; iki taraf için anahtar sabittir ve kapalı tercihi atlar', async () => {
    const inst = await createInstitution(db);
    const mentor = await createUser(db);
    const student = await createUser(db);
    await addMembership(db, { userId: mentor, role: 'ACADEMIC', departmentId: inst.deptA1 });
    await addMembership(db, {
      userId: student,
      role: 'STUDENT',
      departmentId: inst.deptA1,
      entryYear: 2024,
    });
    // Paylaşılan DB'deki eski fixture'lar 100 satırlık taramayı doldurmasın; yalnız bu
    // testin randevusu vadesi gelmiş olsun. Diğer testlerin verisini silmeyiz.
    const earliest = await db.appointment.findFirst({
      orderBy: { endsAt: 'asc' },
      select: { endsAt: true },
    });
    const now = earliest
      ? new Date(earliest.endsAt.getTime() - 24 * 60 * 60 * 1000)
      : new Date('2030-07-20T12:00:00Z');
    const row = await db.appointment.create({
      data: {
        mentorId: mentor,
        menteeId: student,
        startsAt: new Date(now.getTime() - 90 * 60000),
        endsAt: new Date(now.getTime() - 59 * 60000),
        expiresAt: new Date(now.getTime() - 2 * 3600000),
        decidedAt: new Date(now.getTime() - 3 * 3600000),
        mode: 'ONLINE',
        status: 'CONFIRMED',
      },
    });
    appointmentId = row.id;
    await scheduleFeedbackPrompts(db, now);
    expect(send.mock.calls.some(([value]) => value.idempotencyKey.includes(row.id))).toBe(false);
    await scheduleFeedbackPrompts(db, new Date(now.getTime() + 60000));
    await scheduleFeedbackPrompts(db, new Date(now.getTime() + 60000));
    let calls = send.mock.calls
      .map(([value]) => value)
      .filter((value) => value.idempotencyKey.includes(row.id));
    expect(calls).toHaveLength(4);
    expect(new Set(calls.map((value) => value.idempotencyKey)).size).toBe(2);
    for (const call of calls) {
      const app = 'https://feedback.example.invalid';
      const url = `${app}/hesap/gorusme/${row.id}`;
      expect(call.text).toContain(url);
      const rendered = decorateEmail(
        {
          ...call,
          to: 'test@example.invalid',
          subject: 'Görüşmen',
          template: 'appointment.feedback',
        },
        app,
      );
      expect(rendered.html).toContain(`href="${url}"`);
      expect(rendered.html).toMatch(/class="email-button"[^>]+>Görüşmeni değerlendir</);
    }
    await db.notificationPreference.create({
      data: { userId: student, type: 'APPOINTMENT', enabled: false },
    });
    send.mockClear();
    await scheduleFeedbackPrompts(db, new Date(now.getTime() + 60000));
    calls = send.mock.calls
      .map(([value]) => value)
      .filter((value) => value.idempotencyKey.includes(row.id));
    expect(calls.map((value) => value.recipientUserId)).toEqual([mentor]);
  });
});
