import { describe, expect, it } from 'vitest';
import {
  changedNotificationPreferences,
  NOTIFICATION_CATALOG,
  NOTIFICATION_GROUPS,
  NOTIFICATION_TYPES,
  notificationEnabled,
  type NotificationType,
  setNotificationPreferencesSchema,
} from './notifications';

describe('bildirim tercihleri sözleşmesi', () => {
  it('tüm türler katalogda bulunur ve yalnız güvenlik tercihi zorunludur', () => {
    expect(Object.keys(NOTIFICATION_CATALOG)).toEqual([...NOTIFICATION_TYPES]);
    expect(NOTIFICATION_TYPES.filter((type) => NOTIFICATION_CATALOG[type].mandatory)).toEqual([
      'ACCOUNT_SECURITY',
    ]);
  });
  it('kayıt yokken yalnız ilan eşleşmesi kapalıdır; kayıtlı seçim varsayılanı ezer, zorunlu tür hep açıktır (kart 664)', () => {
    expect(NOTIFICATION_TYPES.filter((type) => !NOTIFICATION_CATALOG[type].defaultEnabled)).toEqual(
      ['JOB_MATCH'],
    );
    expect(notificationEnabled('JOB_MATCH')).toBe(false);
    expect(notificationEnabled('JOB_MATCH', null)).toBe(false);
    expect(notificationEnabled('JOB_MATCH', true)).toBe(true);
    expect(notificationEnabled('JOB_MATCH', false)).toBe(false);
    expect(notificationEnabled('CONTACT_REQUEST')).toBe(true);
    expect(notificationEnabled('CONTACT_REQUEST', false)).toBe(false);
    expect(notificationEnabled('ACCOUNT_SECURITY', false)).toBe(true);
  });
  it('tercih ekranı grupları her türü tam bir kez içerir; zorunlu tür en sonda ve tek başınadır', () => {
    const listed = NOTIFICATION_GROUPS.flatMap((group) => [...group.types]);
    expect([...listed].sort()).toEqual([...NOTIFICATION_TYPES].sort());
    expect(new Set(listed).size).toBe(NOTIFICATION_TYPES.length);
    expect(new Set(NOTIFICATION_GROUPS.map((group) => group.id)).size).toBe(
      NOTIFICATION_GROUPS.length,
    );
    expect(NOTIFICATION_GROUPS.at(-1)).toMatchObject({
      id: 'security',
      types: ['ACCOUNT_SECURITY'],
    });
  });
  it('zorunlu türü kapatmayı ve yinelenen türleri reddeder', () => {
    expect(
      setNotificationPreferencesSchema.safeParse({
        items: [{ type: 'ACCOUNT_SECURITY', enabled: false }],
      }).success,
    ).toBe(false);
    expect(
      setNotificationPreferencesSchema.safeParse({
        items: [
          { type: 'CONTACT_REQUEST', enabled: false },
          { type: 'CONTACT_REQUEST', enabled: true },
        ],
      }).success,
    ).toBe(false);
    expect(
      setNotificationPreferencesSchema.safeParse({
        items: [{ type: 'CONTACT_REQUEST', enabled: false }],
      }).success,
    ).toBe(true);
  });
});

describe('değişen tercih anahtarları (kart 676)', () => {
  const items = NOTIFICATION_TYPES.map((type) => ({
    type,
    enabled: NOTIFICATION_CATALOG[type].defaultEnabled,
    mandatory: NOTIFICATION_CATALOG[type].mandatory,
  }));
  const edit = (type: NotificationType, enabled: boolean) =>
    items.map((item) => (item.type === type ? { ...item, enabled } : item));
  it('değişen yoksa boş; yalnız farklı olan anahtar döner', () => {
    expect(changedNotificationPreferences(items, items)).toEqual([]);
    expect(changedNotificationPreferences(edit('CONTACT_REQUEST', false), items)).toEqual([
      { type: 'CONTACT_REQUEST', enabled: false },
    ]);
    expect(changedNotificationPreferences(edit('JOB_MATCH', true), items)).toEqual([
      { type: 'JOB_MATCH', enabled: true },
    ]);
  });
  it('zorunlu tür değişse bile gönderilmez; kaydedilmiş hâlde olmayan tür farklı sayılır', () => {
    expect(changedNotificationPreferences(edit('ACCOUNT_SECURITY', false), items)).toEqual([]);
    expect(changedNotificationPreferences(items, [])).toEqual(
      items.filter((item) => !item.mandatory).map(({ type, enabled }) => ({ type, enabled })),
    );
  });
});
