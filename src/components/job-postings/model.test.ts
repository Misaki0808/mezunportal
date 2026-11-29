import { expect, it } from 'vitest';
import {
  addDays,
  daysRemaining,
  formatDeadline,
  istanbulDay,
  mayPost,
  parseJobFilters,
} from './model';
it('İstanbul gün sınırı ve 60 günlük son tarih', () => {
  const now = new Date('2026-11-08T22:30:00Z');
  expect(istanbulDay(now)).toBe('2026-11-09');
  expect(daysRemaining('2026-11-10', now)).toBe(1);
  expect(addDays(istanbulDay(now), 60)).toBe('2027-01-08');
});
it('son başvuru günü okunur Türkçe tarih olur; geçersiz metin olduğu gibi kalır', () => {
  expect(formatDeadline('2026-12-07')).toBe('7 Aralık 2026');
  expect(formatDeadline('2027-01-01')).toBe('1 Ocak 2027');
  expect(formatDeadline('yarın')).toBe('yarın');
});
it('URL süzgeçleri doğrulanır; hatalı alan sağlam alanı bozmaz', () => {
  expect(parseJobFilters(new URLSearchParams('q=staj&remote=true&withinDays=7&page=-1'))).toEqual({
    q: 'staj',
    remote: true,
    withinDays: 7,
  });
});
it('ekranda ilan paylaşma: mezun/akademisyen ve 4. sınıf ve üstü öğrenci; 1-2-3. sınıf, bekleyen, biten ve başka rol görmez', () => {
  const NOW = new Date('2026-11-26T09:00:00Z'); // akademik yıl 2026
  const m = (
    role: string,
    over: Partial<{
      verificationStatus: string;
      endedAt: Date | null;
      entryYear: number | null;
      classOffset: number;
    }> = {},
  ) => ({
    role,
    departmentId: 'A',
    verificationStatus: 'VERIFIED',
    endedAt: null,
    entryYear: 2023,
    classOffset: 0,
    ...over,
  });
  expect(mayPost([m('STUDENT')], NOW)).toBe(true); // 4. sınıf
  expect(mayPost([m('STUDENT', { entryYear: 2022 })], NOW)).toBe(true); // uzatma
  for (const entryYear of [2024, 2025, 2026, null]) {
    expect(mayPost([m('STUDENT', { entryYear })], NOW)).toBe(false); // 3., 2., 1. sınıf, bilinmeyen
  }
  expect(mayPost([m('STUDENT', { entryYear: 2026, classOffset: -1 })], NOW)).toBe(false); // hazırlık
  expect(mayPost([m('STUDENT', { verificationStatus: 'PENDING' })], NOW)).toBe(false);
  expect(mayPost([m('STUDENT', { endedAt: new Date() })], NOW)).toBe(false);
  expect(mayPost([m('MENTOR')], NOW)).toBe(false);
  expect(mayPost([m('ALUMNI', { entryYear: null })], NOW)).toBe(true);
  expect(mayPost([m('ACADEMIC', { entryYear: null })], NOW)).toBe(true);
  expect(mayPost([m('ACADEMIC', { verificationStatus: 'PENDING' })], NOW)).toBe(false);
  expect(mayPost([m('ALUMNI', { endedAt: new Date() })], NOW)).toBe(false);
  // 1. sınıf öğrenci + mezun üyelik: mezun kuralı geçerli.
  expect(mayPost([m('STUDENT', { entryYear: 2026 }), m('ALUMNI')], NOW)).toBe(true);
});
it('serbest ve sözlük kurum seçimi aynı URL ile doğru alana çevrilir', () => {
  const options = [
    { key: 'abc', companyId: 'abc', name: 'Kurum' },
    { key: 'Bağımsız Kurum', companyId: null, name: 'Bağımsız Kurum' },
  ];
  expect(
    parseJobFilters(new URLSearchParams('organization=abc&location=İstanbul'), options),
  ).toMatchObject({ companyId: 'abc', location: 'İstanbul' });
  expect(
    parseJobFilters(new URLSearchParams('organization=Bağımsız+Kurum'), options),
  ).toMatchObject({ organizationName: 'Bağımsız Kurum' });
});
it('adım denetimi sözleşmenin uzunluk, bağlantı ve koşullu alan kurallarını kullanır', async () => {
  const { postingStepErrors } = await import('./model');
  const content = {
    kind: 'INTERNSHIP',
    title: 'ab',
    organizationName: 'K',
    companyId: null,
    location: null,
    isRemote: false,
    description: '',
    deadlineOn: '',
    applyMethod: 'URL',
    applyUrl: '',
    targetDepartmentIds: [],
    tagIds: [],
    targetGrades: [],
  };
  expect(postingStepErrors(content, 'dep', 0, '2026-11-13')).toEqual(['title', 'organizationName']);
  expect(postingStepErrors(content, 'dep', 1, '2026-11-13')).toEqual([
    'description',
    'location',
    'deadlineOn',
    'targetDepartmentIds',
    'applyUrl',
  ]);
  const valid = {
    ...content,
    title: 'Staj',
    organizationName: 'Kurum',
    isRemote: true,
    description: 'Otuz karakterden uzun bir iş tanımı örneği.',
    deadlineOn: '2026-11-20',
    applyMethod: 'CONTACT_REQUEST',
    applyUrl: null,
    targetDepartmentIds: ['dep'],
  };
  expect(postingStepErrors(valid, 'dep', 0, '2026-11-13')).toEqual([]);
  expect(postingStepErrors(valid, 'dep', 1, '2026-11-13')).toEqual([]);
  expect(postingStepErrors({ ...valid, title: 'İ'.repeat(120) }, 'dep', 0, '2026-11-13')).toEqual(
    [],
  );
  expect(postingStepErrors({ ...valid, title: 'İ'.repeat(121) }, 'dep', 0, '2026-11-13')).toContain(
    'title',
  );
  expect(
    postingStepErrors(
      { ...valid, applyMethod: 'URL', applyUrl: 'javascript:alert(1)' },
      'dep',
      1,
      '2026-11-13',
    ),
  ).toContain('applyUrl');
  expect(
    postingStepErrors({ ...valid, deadlineOn: '2027-02-20' }, 'dep', 1, '2026-11-13'),
  ).toContain('deadlineOn');
});

it('sözleşmedeki görünür alanların her biri tam bir adımda listelidir', async () => {
  const { jobPostingContentSchema } = await import('@/contracts/job-postings');
  const { postingStepFields, postingStepErrors } = await import('./model');
  const hiddenContentFields = ['companyId'];
  const visibleFields = Object.keys(jobPostingContentSchema.shape).filter(
    (key) => !hiddenContentFields.includes(key),
  );
  // `section` sözleşme alanı değil: "Ne paylaşıyorsun?" seçimi; başvuru yolu (applyMethod) ondan türer.
  const mappedContentFields = postingStepFields
    .flat()
    .filter((key) => key !== 'departmentId' && key !== 'section');
  expect([...mappedContentFields].sort()).toEqual(visibleFields.sort());
  expect(new Set(postingStepFields.flat()).size).toBe(postingStepFields.flat().length);
  expect(postingStepErrors({}, '', 0, '2026-11-13')).toContain('departmentId');
  expect(postingStepErrors({}, 'dep', 0, '2026-11-13')).not.toContain('departmentId');
});

it('sektör URL filtresi geçerli kimlikle korunur, geçersiz değer diğer alanı bozmaz', () => {
  const sectorId = '018f0000-0000-7000-8000-000000000001';
  expect(parseJobFilters(new URLSearchParams(`q=staj&sectorId=${sectorId}`))).toMatchObject({
    q: 'staj',
    sectorId,
  });
  expect(parseJobFilters(new URLSearchParams(`q=staj&sectorId=${'x'.repeat(65)}`))).toEqual({
    q: 'staj',
  });
});
