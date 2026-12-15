'use client';

import { userTextLength } from '@/lib/user-text';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type RefObject, useRef, useState, useTransition } from 'react';

import { EXPERIENCE_TYPES } from '@/contracts/experience';
import {
  MEETING_MODES,
  MENTOR_TYPES,
  mentorFilterToParams,
  searchMentorsSchema,
  type MentorPage,
  type SearchMentorsInput,
  type SimilarMentors,
} from '@/contracts/mentor-directory';
import {
  ActiveFilters,
  type ActiveFilterItem,
  Button,
  ChevronDownIcon,
  buttonClasses,
  Checkbox,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Pagination,
  Select,
  Switch,
  Sheet,
  Skeleton,
} from '@/components/ui';
import { SearchBar } from '@/components/directory/search-bar';
import {
  useSearchResultFocus,
  type SearchResultFocusProps,
} from '@/components/directory/use-search-result-focus';

import { MentorCard } from './mentor-card';
import { MentorQuickFilterRail } from './quick-filter-rail';
import { SimilarMentors as SimilarSection } from './similar-mentors';

type Filter = SearchMentorsInput;
type ListKey = 'mentorTypes' | 'experienceTypes' | 'meetingModes';

type Props = {
  filter: Filter;
  results: MentorPage;
  sectors: { id: string; name: string }[];
  similar: SimilarMentors | null;
  /** Mentor olabilen ama profili henüz kapalı kullanıcı: boş dizinde eylem "mentorluğu aç" olur. */
  canOpenMentoring?: boolean;
};

const BASE_PATH = '/mentorlar';

/** Mentor bul: filtreler URL'de; mobilde alt sayfa, geniş ekranda kenar paneli (ortak `FilterShell`). */
export function MentorDirectory(props: Props) {
  const { ref, searchPending, submitSearch } = useSearchResultFocus();
  const quickScrollPositionRef = useRef(0);
  return (
    <MentorDirectoryContent
      key={mentorFilterToParams(props.filter).toString()}
      {...props}
      ref={ref}
      quickScrollPositionRef={quickScrollPositionRef}
      searchPending={searchPending}
      submitSearch={submitSearch}
    />
  );
}

function MentorDirectoryContent({
  filter,
  results,
  sectors,
  similar,
  canOpenMentoring = false,
  ref,
  quickScrollPositionRef,
  searchPending,
  submitSearch,
}: Props & SearchResultFocusProps & { quickScrollPositionRef: RefObject<number> }) {
  const t = useTranslations('mentors');
  const directory = useTranslations('directory');
  const experienceTypes = useTranslations('experiences.types');
  const chips = useTranslations('ui.activeFilters');
  const router = useRouter();
  const [draft, setDraft] = useState<Filter>(filter);
  const [invalid, setInvalid] = useState(false);
  const [filterPending, startTransition] = useTransition();
  const pending = filterPending || searchPending;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(filter.q ?? '');

  const href = (next: Filter) => {
    const params = mentorFilterToParams(next).toString();
    return `${BASE_PATH}${params ? `?${params}` : ''}`;
  };

  /** Geçerliyse URL'e yazar (`true`); geçersizse alan hatasını gösterir ve `false` döner. */
  function go(next: Filter, focusResult = false): boolean {
    if (pending) return false;
    const parsed = searchMentorsSchema.safeParse(next);
    if (!parsed.success) {
      setInvalid(true);
      return false;
    }
    setInvalid(false);
    const navigate = () => router.push(href(parsed.data));
    if (focusResult) submitSearch(navigate);
    else startTransition(navigate);
    return true;
  }

  const update = (patch: Partial<Filter>) =>
    setDraft((previous) => ({ ...previous, ...patch, page: 1 }));
  const toggle = (key: ListKey, value: string) =>
    setDraft((previous) => {
      const current = (previous[key] ?? []) as string[];
      const next = current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value];
      return { ...previous, [key]: next.length > 0 ? next : undefined, page: 1 } as Filter;
    });

  const labelOf = (key: ListKey, value: string) =>
    key === 'mentorTypes'
      ? t(`types.${value as 'ALUMNI'}`)
      : key === 'meetingModes'
        ? t(`modes.${value as 'ONLINE'}`)
        : experienceTypes(value as 'INTERNSHIP');

  const named = (name: string, value: string) => chips('value', { name, value });
  const active: ActiveFilterItem[] = [
    ...(filter.q
      ? [
          {
            key: 'q',
            label: named(chips('search'), filter.q),
            onRemove: () => {
              setQuery('');
              go({ ...filter, q: undefined, page: 1 });
            },
          },
        ]
      : []),
    ...(['mentorTypes', 'experienceTypes', 'meetingModes'] as const).flatMap((key) =>
      ((filter[key] ?? []) as string[]).map((value) => ({
        key: `${key}-${value}`,
        label:
          key === 'experienceTypes'
            ? named(t('filters.experienceTypes'), labelOf(key, value))
            : labelOf(key, value),
        onRemove: () =>
          go({
            ...filter,
            [key]: ((filter[key] ?? []) as string[]).filter((item) => item !== value).length
              ? ((filter[key] ?? []) as string[]).filter((item) => item !== value)
              : undefined,
            page: 1,
          } as Filter),
      })),
    ),
    ...(filter.sectorId
      ? [
          {
            key: 'sector',
            label: named(
              t('filters.sector'),
              sectors.find((sector) => sector.id === filter.sectorId)?.name ?? filter.sectorId,
            ),
            onRemove: () => go({ ...filter, sectorId: undefined, page: 1 }),
          },
        ]
      : []),
    ...(filter.company
      ? [
          {
            key: 'company',
            label: named(t('filters.company'), filter.company),
            onRemove: () => go({ ...filter, company: undefined, page: 1 }),
          },
        ]
      : []),
    ...(filter.title
      ? [
          {
            key: 'title',
            label: named(t('filters.title'), filter.title),
            onRemove: () => go({ ...filter, title: undefined, page: 1 }),
          },
        ]
      : []),
    ...(filter.skill
      ? [
          {
            key: 'skill',
            label: named(t('filters.skill'), filter.skill),
            onRemove: () => go({ ...filter, skill: undefined, page: 1 }),
          },
        ]
      : []),
    ...(filter.onlyAvailable
      ? [
          {
            key: 'available',
            label: t('filters.onlyAvailable'),
            onRemove: () => go({ ...filter, onlyAvailable: undefined, page: 1 }),
          },
        ]
      : []),
  ];

  const group = (key: ListKey, legend: string, values: readonly string[]) => (
    <fieldset className="flex flex-col">
      <legend className="mb-1 font-medium text-fg">{legend}</legend>
      {values.map((value) => (
        <Checkbox
          key={value}
          label={labelOf(key, value)}
          checked={((draft[key] ?? []) as string[]).includes(value)}
          onChange={() => toggle(key, value)}
        />
      ))}
    </fieldset>
  );

  const tooShort = (value?: string) => invalid && value !== undefined && userTextLength(value) < 2;
  const filters = (includeQuick: boolean) => (
    <div className="flex flex-col gap-5">
      {includeQuick && (
        <>
          <Switch
            label={t('filters.onlyAvailable')}
            description={t('filters.onlyAvailableHint')}
            checked={draft.onlyAvailable === true}
            onChange={(event) => update({ onlyAvailable: event.target.checked || undefined })}
          />
          {group('mentorTypes', t('filters.mentorTypes'), MENTOR_TYPES)}
          {sectors.length > 0 ? (
            <Field label={t('filters.sector')}>
              {(control) => (
                <Select
                  {...control}
                  value={draft.sectorId ?? ''}
                  onChange={(event) => update({ sectorId: event.target.value || undefined })}
                >
                  <option value="">{t('filters.all')}</option>
                  {sectors.map((sector) => (
                    <option key={sector.id} value={sector.id}>
                      {sector.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          ) : (
            <p className="text-sm text-fg-muted">{t('filters.noSectors')}</p>
          )}
        </>
      )}
      <Field
        label={t('filters.company')}
        error={tooShort(draft.company) ? t('filters.invalid') : undefined}
      >
        {(control) => (
          <Input
            {...control}
            maxLength={100}
            value={draft.company ?? ''}
            onChange={(event) => update({ company: event.target.value || undefined })}
          />
        )}
      </Field>
      <Field
        label={t('filters.title')}
        error={tooShort(draft.title) ? t('filters.invalid') : undefined}
      >
        {(control) => (
          <Input
            {...control}
            maxLength={100}
            value={draft.title ?? ''}
            onChange={(event) => update({ title: event.target.value || undefined })}
          />
        )}
      </Field>
      <Field label={t('filters.skill')}>
        {(control) => (
          <Input
            {...control}
            maxLength={200}
            value={draft.skill ?? ''}
            onChange={(event) => update({ skill: event.target.value || undefined })}
          />
        )}
      </Field>
      {group('meetingModes', t('filters.meetingModes'), MEETING_MODES)}
      {group('experienceTypes', t('filters.experienceTypes'), EXPERIENCE_TYPES)}
    </div>
  );

  const hasFilter = active.length > 0;
  // Aralık dışı sayfa: toplam var ama bu sayfa boş; "henüz mentor yok" demek çelişir.
  const outOfRange = results.items.length === 0 && results.page > 1;
  const quickToggle = (key: 'mentorTypes' | 'onlyAvailable', value?: string) => {
    const current = filter.mentorTypes ?? [];
    const next: Filter =
      key === 'onlyAvailable'
        ? { ...filter, onlyAvailable: !filter.onlyAvailable, page: 1 }
        : {
            ...filter,
            mentorTypes: current.includes(value as (typeof MENTOR_TYPES)[number])
              ? current.filter((item) => item !== value)
              : [...current, value as (typeof MENTOR_TYPES)[number]],
            page: 1,
          };
    next.q = query.trim() || undefined;
    if (next.mentorTypes?.length === 0) next.mentorTypes = undefined;
    setDraft(next);
    go(next);
  };
  const chipClass = (selected: boolean) =>
    `press-control inline-flex min-h-11 shrink-0 items-center rounded-full border px-2 text-sm font-semibold lg:px-3 max-lg:focus-visible:-outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary ${selected ? 'border-primary bg-primary text-on-primary' : 'border-border-control bg-surface text-fg'}`;
  const close = () => {
    setDraft(filter);
    setOpen(false);
  };
  const apply = () => {
    if (go({ ...draft, q: query.trim() || undefined, page: 1 })) setOpen(false);
  };
  const clear = () => {
    setQuery('');
    setDraft({});
    go({});
  };
  return (
    <div className="w-full">
      <PageHeader
        className="max-lg:[&>div>p]:hidden max-lg:[&>div>h1]:mt-0"
        eyebrow={t('eyebrow')}
        title={t('title')}
        description={t('description')}
      />
      <div className="mt-3 flex min-w-0 flex-wrap items-start gap-2 lg:mt-6">
        <SearchBar
          className="min-w-0 flex-[1_1_100%] !rounded-none !border-0 !bg-transparent !p-0 !shadow-none lg:flex-[1_1_15rem]"
          label={t('search')}
          hint={t('searchPlaceholder')}
          wideHint={t('wideSearchPlaceholder')}
          accessibleHint={t('searchDescription')}
          submitLabel={t('searchButton')}
          submitVariant="secondary"
          trailing={
            <Button
              variant="secondary"
              className="shrink-0 lg:hidden"
              onClick={() => setOpen(true)}
            >
              {t('filters.button')}
            </Button>
          }
          error={invalid && userTextLength(query) === 1 ? t('filters.invalid') : undefined}
          pendingReason={pending ? directory('loading') : undefined}
          onSubmit={(event) => {
            event.preventDefault();
            go({ ...filter, q: query.trim() || undefined, page: 1 }, true);
          }}
          input={{
            value: query,
            maxLength: 100,
            onChange: (event) => {
              setQuery(event.target.value);
              setInvalid(false);
            },
          }}
        />
        <MentorQuickFilterRail scrollPositionRef={quickScrollPositionRef}>
          <button
            type="button"
            aria-label={t('filters.onlyAvailable')}
            aria-pressed={filter.onlyAvailable === true}
            disabled={pending}
            className={chipClass(filter.onlyAvailable === true)}
            onClick={() => quickToggle('onlyAvailable')}
          >
            <span className="lg:hidden">{t('filters.onlyAvailableQuick')}</span>
            <span className="hidden lg:inline">{t('filters.onlyAvailable')}</span>
          </button>
          {MENTOR_TYPES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={(filter.mentorTypes ?? []).includes(value)}
              disabled={pending}
              className={chipClass((filter.mentorTypes ?? []).includes(value))}
              onClick={() => quickToggle('mentorTypes', value)}
            >
              {t(`types.${value}`)}
            </button>
          ))}
          {sectors.length > 0 && (
            <label className="hidden min-h-11 shrink-0 items-center gap-2 text-sm font-semibold lg:flex">
              <span>{t('filters.sector')}</span>
              <span className="relative inline-flex">
                <select
                  className="min-h-11 max-w-36 appearance-none rounded-full border border-border-control bg-surface py-2 pr-8 pl-3 text-base text-fg lg:max-w-40"
                  value={filter.sectorId ?? ''}
                  disabled={pending}
                  onChange={(event) => {
                    const next = {
                      ...filter,
                      q: query.trim() || undefined,
                      sectorId: event.target.value || undefined,
                      page: 1,
                    };
                    setDraft(next);
                    go(next);
                  }}
                >
                  <option value="">{t('filters.all')}</option>
                  {sectors.map((sector) => (
                    <option key={sector.id} value={sector.id}>
                      {sector.name}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-fg-muted"
                />
              </span>
            </label>
          )}
        </MentorQuickFilterRail>
      </div>
      <details className="mt-2 hidden lg:block">
        <summary className="press-control inline-flex min-h-11 cursor-pointer items-center font-semibold text-primary">
          {t('filters.more')}
        </summary>
        <div className="mt-3 rounded-card border border-border bg-surface p-5">
          {filters(false)}
          <div className="mt-5">
            <Button
              loading={pending}
              {...(pending
                ? { disabled: true as const, disabledReason: directory('loading') }
                : { disabled: false as const })}
              onClick={apply}
            >
              {directory('apply')}
            </Button>
          </div>
        </div>
      </details>
      <Sheet
        open={open}
        onClose={close}
        title={t('filters.button')}
        footer={
          <>
            <Button
              loading={pending}
              {...(pending
                ? { disabled: true as const, disabledReason: directory('loading') }
                : { disabled: false as const })}
              onClick={apply}
            >
              {directory('apply')}
            </Button>
            <Button variant="secondary" onClick={close}>
              {directory('cancel')}
            </Button>
          </>
        }
      >
        {filters(true)}
      </Sheet>
      <section aria-busy={pending} className="mt-4 min-w-0">
        {similar && <SimilarSection data={similar} />}
        <ActiveFilters items={active} clear={{ onClear: clear }} className="mb-3" />
        {!hasFilter && results.total === 0 ? (
          <p
            ref={ref}
            role="status"
            aria-label={directory('resultCount', { count: 0 })}
            className="sr-only"
            tabIndex={-1}
          />
        ) : (
          <p
            ref={ref}
            className="font-semibold"
            aria-live="polite"
            aria-atomic="true"
            tabIndex={-1}
          >
            {directory('resultCount', { count: results.total })}
          </p>
        )}
        {pending ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3" role="status">
            <span className="sr-only">{directory('loading')}</span>
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
            <Skeleton className="h-48" />
          </div>
        ) : outOfRange ? (
          <EmptyState
            title={directory('pageEmptyTitle')}
            description={directory('pageEmptyDescription')}
            action={
              <Link
                href={href({ ...filter, page: 1 })}
                className={buttonClasses({ variant: 'secondary' })}
              >
                {directory('firstPage')}
              </Link>
            }
          />
        ) : results.items.length === 0 ? (
          <EmptyState
            title={hasFilter ? t('empty.title') : t('empty.none')}
            description={
              hasFilter
                ? t('empty.description')
                : t(canOpenMentoring ? 'empty.noneMentorDescription' : 'empty.noneDescription')
            }
            action={
              hasFilter ? (
                <Button variant="secondary" onClick={() => go({})}>
                  {chips('clear')}
                </Button>
              ) : canOpenMentoring ? (
                <Link href="/mentor/ayarlar" className={buttonClasses()}>
                  {t('empty.noneMentorAction')}
                </Link>
              ) : (
                <Link href="/deneyimler" className={buttonClasses()}>
                  {t('empty.noneAction')}
                </Link>
              )
            }
          />
        ) : (
          <>
            <h2 className="sr-only">{t('resultsHeading')}</h2>
            <ul className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {results.items.map((mentor) => (
                <li key={mentor.userId} className="min-w-0">
                  <MentorCard
                    mentor={mentor}
                    returnTo={href(filter)}
                    mode={filter.meetingModes?.length === 1 ? filter.meetingModes[0] : undefined}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
        <Pagination
          className="mt-6"
          page={results.page}
          pageCount={Math.ceil(results.total / results.pageSize)}
          hrefFor={(page) => href({ ...filter, page })}
        />
      </section>
    </div>
  );
}
