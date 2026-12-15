import { capPage } from '@/lib/list-params';
import {
  JOB_POSTING_PAGE_MAX,
  jobPostingContentSchema,
  jobPostingIdSchema,
  saveJobPostingDraftSchema,
  searchJobPostingsSchema,
  type JobPostingSection,
  type SearchJobPostingsInput,
} from '@/contracts/job-postings';

import {
  canPostAnywhere,
  deadlineProblem,
  istanbulDay as dayInIstanbul,
  daysLeft,
  type AuthorMembershipFact,
} from '@/server/rules/jobPosting';
export { addDays } from '@/server/rules/jobPosting';

/** Sekme adresi parametresi (`/ilanlar?tur=kisisel`): paylaşılabilir; yoksa sunucu bölümü seçer. */
export const SECTION_PARAM = { PERSONAL: 'kisisel', EXTERNAL: 'disaridan' } as const;
export const SAVED_POSTINGS_PARAM = 'kaydedilen';

export function savedPostingsQuery(page: number): string {
  return `?${SAVED_POSTINGS_PARAM}=1${page > 1 ? `&page=${page}` : ''}`;
}

export function savedPostingsHref(page = 1): string {
  return `/ilanlar${savedPostingsQuery(page)}`;
}

export function savedPostingPage(params: URLSearchParams): number | undefined {
  if (params.get(SAVED_POSTINGS_PARAM) !== '1') return undefined;
  return parseJobFilters(params).page ?? 1;
}
export function sectionFromParam(value: string | null): JobPostingSection | undefined {
  return value === SECTION_PARAM.PERSONAL
    ? 'PERSONAL'
    : value === SECTION_PARAM.EXTERNAL
      ? 'EXTERNAL'
      : undefined;
}
export type PostingSearchParams = Record<string, string | string[] | undefined>;

export function postingListQuery(
  filters: SearchJobPostingsInput,
  section = filters.section,
  page = filters.page,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (
      key !== 'page' &&
      key !== 'pageSize' &&
      key !== 'section' &&
      value !== undefined &&
      value !== false &&
      value !== ''
    )
      params.set(key, String(value));
  }
  if (section) params.set('tur', SECTION_PARAM[section]);
  if (page && page > 1) params.set('page', String(page));
  return params.size ? `?${params}` : '';
}

/** Ayrıntıdan dönerken yalnız ilan listesinin doğrulanmış süzgeçlerini taşı. */
export function postingReturnQuery(raw: PostingSearchParams = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'string') params.set(key, value);
  }
  const savedPage = savedPostingPage(params);
  return savedPage === undefined
    ? postingListQuery(parseJobFilters(params))
    : savedPostingsQuery(savedPage);
}

/** Süzgeçleri koruyup yalnız bölümü değiştiren bağlantı (sayfa sıfırlanır). */
export function sectionHref(filters: SearchJobPostingsInput, section: JobPostingSection): string {
  return `/ilanlar${postingListQuery(filters, section, 1)}`;
}

export function submittedPostingId(value: string | string[] | undefined): string | undefined {
  return jobPostingIdSchema.shape.postingId.safeParse(value).data;
}

export function myPostingsFocusHref(postingId: string): string {
  return `/ilanlarim?ilan=${encodeURIComponent(postingId)}`;
}

/** Ekrandaki sıralama: ilk hataya odaklanmak ve sunucudan gelen yolu aynı adıma taşımak için. */
export const postingStepFields = [
  ['section', 'applyMethod', 'kind', 'title', 'organizationName', 'departmentId'],
  [
    'description',
    'location',
    'isRemote',
    'deadlineOn',
    'targetDepartmentIds',
    'tagIds',
    'targetGrades',
    'applyUrl',
  ],
] as const;

export function postingFieldStep(field: string): 0 | 1 | undefined {
  if ((postingStepFields[0] as readonly string[]).includes(field)) return 0;
  if ((postingStepFields[1] as readonly string[]).includes(field)) return 1;
  return undefined;
}

/** Kurallar tamamlanmış ilan ve taslak sözleşmesinden; başka adımın hataları geçişi engellemez. */
export function postingStepErrors(
  content: Record<string, unknown>,
  departmentId: string,
  step: 0 | 1,
  today: string,
): string[] {
  const fields = new Set<string>();
  const parsed = jobPostingContentSchema.safeParse(content);
  if (!parsed.success) for (const issue of parsed.error.issues) fields.add(String(issue.path[0]));
  if (!saveJobPostingDraftSchema.shape.departmentId.safeParse(departmentId).success)
    fields.add('departmentId');
  // Ne paylaşıldığı seçilmediyse başvuru yolu da yoktur: hata ilk adımdaki seçime bağlanır, ikinci adımı kilitlemez.
  if (!content.applyMethod) {
    fields.add('section');
    fields.delete('applyMethod');
    fields.delete('applyUrl');
  }
  if (
    typeof content.deadlineOn === 'string' &&
    content.deadlineOn &&
    deadlineProblem(content.deadlineOn, today)
  )
    fields.add('deadlineOn');
  return postingStepFields[step].filter((field) => fields.has(field));
}

/** `YYYY-MM-DD` gün metnini okunur Türkçe tarihe çevirir ("2026-12-07" → "7 Aralık 2026"); gün kayması olmasın diye UTC. */
export function formatDeadline(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeZone: 'UTC' }).format(date);
}

/** Varsayılan an ile sunucunun da kullandığı İstanbul takvimi. */
export function istanbulDay(now = new Date()): string {
  return dayInIstanbul(now);
}
export function daysRemaining(deadline: string, now = new Date()): number {
  return daysLeft(deadline, istanbulDay(now));
}
export function parseJobFilters(
  params: URLSearchParams,
  organizations: readonly { key: string; companyId: string | null; name: string }[] = [],
): SearchJobPostingsInput {
  const selected = organizations.find((item) => item.key === params.get('organization'));
  const candidate = {
    ...(params.get('q') ? { q: params.get('q') } : {}),
    ...(params.get('departmentId') ? { departmentId: params.get('departmentId') } : {}),
    ...(params.get('sectorId') ? { sectorId: params.get('sectorId') } : {}),
    ...(selected
      ? selected.companyId
        ? { companyId: selected.companyId }
        : { organizationName: selected.name }
      : params.get('companyId')
        ? { companyId: params.get('companyId') }
        : params.get('organizationName')
          ? { organizationName: params.get('organizationName') }
          : {}),
    ...(params.get('location') ? { location: params.get('location') } : {}),
    ...(params.get('kind') ? { kind: params.get('kind') } : {}),
    ...(sectionFromParam(params.get('tur'))
      ? { section: sectionFromParam(params.get('tur')) }
      : {}),
    ...(params.get('remote') === 'true' ? { remote: true } : {}),
    ...(params.get('withinDays') ? { withinDays: Number(params.get('withinDays')) } : {}),
    ...(params.get('page') ? { page: Number(params.get('page')) } : {}),
  };
  // Üst sınırı aşan sayfa geçersiz sayılıp birinci sayfaya değil, son geçerli sayfaya çekilir (sayfa ekranda yönlendirir).
  const valid = searchJobPostingsSchema.safeParse(capPage(candidate, JOB_POSTING_PAGE_MAX));
  if (valid.success) return valid.data;
  // Bozuk paylaşılan URL tek bir alan yüzünden sayfayı kırmaz.
  const result: SearchJobPostingsInput = {};
  for (const [key, value] of Object.entries(candidate)) {
    const parsed = searchJobPostingsSchema.safeParse({ [key]: value });
    if (parsed.success) Object.assign(result, { [key]: value });
  }
  // Birlikte yine geçersizse (ör. aynı anda şirket ve kurum adı) süzgeçsiz varsayılana dönülür.
  return searchJobPostingsSchema.safeParse(result).success ? result : {};
}
/** Ekranda “İlan paylaş” ve “İlanlarım” görünsün mü: mezun/akademisyen ya da 4. sınıf ve üstü doğrulanmış öğrenci. Yetki sunucuda yeniden denetlenir. */
export function mayPost(memberships: readonly AuthorMembershipFact[], now: Date): boolean {
  return canPostAnywhere(memberships, now);
}
