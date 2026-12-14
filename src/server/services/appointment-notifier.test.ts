import { execFileSync } from 'node:child_process';
import { beforeAll, expect, it, vi } from 'vitest';

import {
  SUBPROCESS_TEST_TIMEOUT_MS,
  SUBPROCESS_TIMEOUT_MS,
  warmUpSubprocess,
} from '@/test/subprocess';

beforeAll(warmUpSubprocess, SUBPROCESS_TEST_TIMEOUT_MS);

it(
  'randevu bildirimi bağımsız react-server worker sürecinde React istemci API gerektirmez',
  () => {
    const output = execFileSync(
      process.execPath,
      [
        '--conditions=react-server',
        '--import',
        'tsx',
        '--input-type=module',
        '-e',
        `await import('./src/server/jobs/appointment.ts');
   const {buildAppointmentEmail}=await import('./src/server/services/appointment-notifier.ts');
   const email=buildAppointmentEmail({event:'confirmed',appointmentId:'worker-proof',recipient:{userId:'recipient',email:'example@example.invalid'},counterpartName:'Deneme',startsAt:new Date('2030-06-17T06:00:00Z'),mode:'ONLINE',withReminder:true});
   process.stdout.write(JSON.stringify({subject:email.subject,complete:!email.text.includes('{when}'),reminder:email.text.includes('24 saat')}));`,
      ],
      { encoding: 'utf8', timeout: SUBPROCESS_TIMEOUT_MS },
    );
    expect(JSON.parse(output)).toEqual({
      subject: 'Randevun onaylandı',
      complete: true,
      reminder: true,
    });
  },
  SUBPROCESS_TEST_TIMEOUT_MS,
);

it.each(['requested', 'confirmed', 'cancelled', 'reminder'] as const)(
  'planlanmış %s e-postası randevu terimini kullanır ve alanları doldurur',
  async (event) => {
    const { buildAppointmentEmail } = await import('./appointment-notifier');
    const email = buildAppointmentEmail({
      event,
      appointmentId: 'terminology-proof',
      recipient: { userId: 'recipient', email: 'example@example.invalid' },
      counterpartName: 'Deneme',
      startsAt: new Date('2030-06-17T06:00:00Z'),
      expiresAt: new Date('2030-06-16T06:00:00Z'),
      mode: 'ONLINE',
      withReminder: true,
    });
    expect(email.text).toMatch(/randevu/i);
    expect(email.text).not.toMatch(/\{(?:name|when|mode|deadline|details|reminder|reason)\}/);
  },
);

it('hatırlatma bildiricisi ayrıntı adresini e-posta kuyruğuna taşır', async () => {
  const { createAppointmentNotifier } = await import('./appointment-notifier');
  const enqueue = vi.fn().mockResolvedValue(undefined);

  await createAppointmentNotifier(enqueue).notify({
    event: 'reminder',
    appointmentId: 'randevu-1',
    recipient: { userId: 'recipient', email: 'example@example.invalid' },
    counterpartName: 'Deneme',
    startsAt: new Date('2030-06-17T06:00:00Z'),
    mode: 'ONLINE',
  });

  expect(enqueue).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      template: 'appointment.reminder',
      actionPath: '/randevular/randevu-1',
    }),
  );
});
