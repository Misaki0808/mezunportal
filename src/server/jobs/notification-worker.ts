import { QUEUE_MAINTENANCE } from './queue-maintenance';
import { writeWorkerLog } from './worker-log';
import 'server-only';
import { PgBoss } from 'pg-boss';
import { getEnv } from '@/lib/env';
import { getDb } from '../db';
import { getStorage } from '../external/storage';
import { expireRequests } from '../services/cv-review-request';
import { createCvReviewNotifier } from '../services/cv-review-notifier';
import { relayPendingNotifications } from './notification-intent-worker';
import { purgeFiles } from '../services/files-purge';
import { purgeExpiredLinkedinFiles } from '../services/cv-parse';
import { purgeExpiredAuth } from '../services/auth-cleanup';
import { purgeFailedNotificationIntents } from '../services/notification-intent-cleanup';
import { detachOldEmailLogs } from '../services/email-log-cleanup';
import { detachOldEvents } from '../services/event';
import { expireJobPostings } from '../services/job-postings';
import { notifyInterestedJobPostings } from '../repositories/job-postings';
import { runDailyPoints } from '../services/points';
import { runSuspicionScan } from '../services/points-scan';
import { scheduleFeedbackPrompts } from './feedback-task';
import { remindUnreadMessages } from './message-reminder-task';
import { alumniStillThere, profileFreshness, studentEmailMigration } from './notification-tasks';
import { scheduleApplicationWindows } from './application-window-task';
import { scheduleMonthlyDigests } from './monthly-digest-task';
import { freezeDueAwardCycles } from '../services/year-alumni';
import { rotateMonthlyAlumni } from '../services/alumni-story';
import { purgeCampusEventNetworks } from '../services/campus-event';
import { loggedJob } from '../unexpected-log';
import { purgeProfilePhotos } from '../services/profile-photo-purge';
import { publishDueHavuz } from '../services/havuz-publication';

/** Görev adları dışında kişi, bağlantı ve sağlayıcı hata bilgisi günlüğe yazılmaz. */
export async function createNotificationRuntime() {
  const boss = new PgBoss({
    connectionString: getEnv().DATABASE_URL,
    max: 4,
    schedule: true,
    supervise: true,
    persistWarnings: false,
    ...QUEUE_MAINTENANCE,
  });
  boss.on('error', () => writeWorkerLog('stderr', 'notifications.queue: unavailable'));
  const tasks = {
    'profile.freshness': () => profileFreshness(getDb()),
    'alumni.stillThere': () => alumniStillThere(getDb()),
    'student.emailMigration': () => studentEmailMigration(getDb()),
    'cvReview.expire': () =>
      expireRequests({
        db: getDb(),
        storage: getStorage(),
        notify: createCvReviewNotifier(getDb()),
      }),
    'notification.relay': () => relayPendingNotifications(),
    'messages.remind': () => remindUnreadMessages(getDb()),
    'notification.purgeFailed': () => purgeFailedNotificationIntents(getDb()),
    'files.purge': () => purgeFiles(getDb(), getStorage()),
    'profilePhoto.purge': async () => {
      const { scanned, removed, failed } = await purgeProfilePhotos(getDb(), getStorage());
      writeWorkerLog('stdout', `profilePhoto.purge: ${scanned} ${removed} ${failed}`);
    },
    'linkedin.purge': () =>
      purgeExpiredLinkedinFiles({ db: getDb(), storage: getStorage(), llm: null }),
    'auth.purge': () => purgeExpiredAuth(getDb()),
    'events.detach': () => detachOldEvents(getDb(), new Date()),
    'emailLog.detach': () => detachOldEmailLogs(getDb(), new Date()),
    'appointment.feedback': () => scheduleFeedbackPrompts(getDb()),
    'havuz.publish': () => publishDueHavuz(getDb()),
    // Puan motoru (P1-16): gecikmesi dolanı kesinleştir + son 14 günde kaçırılan puanı tamamla; şüphe taraması.
    'points.finalize': () => runDailyPoints({ db: getDb() }),
    'points.suspicionScan': () => runSuspicionScan({ db: getDb() }),
    // İlanlar (P2-04): son başvuru günü geçen ilanı kapat (günlük, İstanbul; idempotent).
    'postings.expire': () => expireJobPostings({ db: getDb() }),
    'postings.interest': () => notifyInterestedJobPostings(getDb()),
    'applications.remind': () => scheduleApplicationWindows(getDb()),
    'monthly.digest': () => scheduleMonthlyDigests(getDb()),
    'awards.freeze': () => freezeDueAwardCycles(getDb()),
    'alumni.monthlyRotate': () => rotateMonthlyAlumni(getDb()),
    'campusEvent.purgeNetworks': () => purgeCampusEventNetworks(getDb()),
  };
  try {
    await boss.start();
    for (const [name, task] of Object.entries(tasks)) {
      await boss.createQueue(name, { retryLimit: 3, retryDelay: 60, retryBackoff: true });
      await boss.work(name, { batchSize: 1 }, async () => {
        await loggedJob(name, async () => {
          await task();
        });
      });
      await boss.schedule(
        name,
        name === 'monthly.digest'
          ? '0 8 * * *'
          : name === 'alumni.monthlyRotate'
            ? '0 0 1 * *'
            : name === 'applications.remind'
              ? '0 9 1 * *'
              : name === 'messages.remind'
                ? '*/10 * * * *'
                : name === 'postings.interest'
                  ? '*/5 * * * *'
                  : [
                        'linkedin.purge',
                        'notification.relay',
                        'appointment.feedback',
                        'havuz.publish',
                        'cvReview.expire',
                        'awards.freeze',
                      ].includes(name)
                    ? '* * * * *'
                    : '0 3 * * *',
        {},
        { tz: 'Europe/Istanbul', missed: 'once' },
      );
    }
    return { stop: () => boss.stop({ graceful: true, timeout: 15_000 }) };
  } catch {
    await boss.stop().catch(() => undefined);
    throw new Error('NOTIFICATION_WORKER_UNAVAILABLE');
  }
}
