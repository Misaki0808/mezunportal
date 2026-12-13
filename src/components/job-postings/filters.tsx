'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useId, useState, type ComponentProps } from 'react';
import type {
  JobPostingFilterOptions,
  JobPostingSection,
  SearchJobPostingsInput,
} from '@/contracts/job-postings';
import { omitEmptyFields } from '@/components/directory/omit-empty-fields';
import { QuickChip } from '@/components/directory/quick-chip';
import { SearchBar } from '@/components/directory/search-bar';
import {
  ActiveFilters,
  Button,
  ChevronDownIcon,
  Field,
  Select,
  Sheet,
  type ActiveFilterItem,
} from '@/components/ui';
import { SECTION_PARAM, sectionHref } from './model';

type Props = {
  filters: SearchJobPostingsInput;
  section: JobPostingSection;
  options: JobPostingFilterOptions;
  sectors: readonly { id: string; name: string }[];
  searchVariant?: ComponentProps<typeof SearchBar>['submitVariant'];
};

/** Geniş ekranda yonga kümelerinin görünen adı; kümeyi adlandıran metin yongaların kendisidir (telefonda yer kaplamaz). */
const GROUP_LABEL = 'hidden text-sm font-semibold text-fg-muted lg:inline';

/**
 * İlan listesinin süzgeç kartı: üstte arama, altında tür · çalışma biçimi · konum (dokununca hemen uygulanır), az kullanılanlar tek
 * "Diğer filtreler"de (telefonda alt sayfa, ≥ lg'de açılır bölüm). Seçili her süzgeç kartın altında etiket olur. Durum adrestedir
 * (GET parametreleri); kart yalnız sunumdur.
 */
export function PostingFilters({ filters, section, options, sectors, searchVariant }: Props) {
  const t = useTranslations('jobs');
  const active = useTranslations('ui.activeFilters');
  const filterFormId = useId();
  const locationId = useId();
  const router = useRouter();
  const [query, setQuery] = useState(filters.q ?? '');
  const [queryError, setQueryError] = useState(false);
  const [open, setOpen] = useState(false);
  const [filterEpoch, setFilterEpoch] = useState(0);
  const [navigating, setNavigating] = useState(false);
  const sectionParam = SECTION_PARAM[section];
  // Proje / ekip arkadaşı yalnız kişisel ilanda olur: dışarıdan sekmesinde seçenek sunulmaz.
  const kinds =
    section === 'PERSONAL'
      ? (['INTERNSHIP', 'JOB', 'PROJECT'] as const)
      : (['INTERNSHIP', 'JOB'] as const);
  const organization = options.organizations.find((c) =>
    c.companyId ? c.companyId === filters.companyId : c.name === filters.organizationName,
  );

  function quickFilter(patch: Partial<SearchJobPostingsInput>) {
    if (navigating) return;
    const trimmed = query.trim();
    if (trimmed.length === 1) {
      setQueryError(true);
      return;
    }
    setQueryError(false);
    setNavigating(true);
    router.push(sectionHref({ ...filters, q: trimmed || undefined, ...patch }, section));
  }

  const chip = (key: string, label: string, patch: Partial<SearchJobPostingsInput>) => ({
    key,
    label,
    href: sectionHref({ ...filters, ...patch }, section),
  });
  const named = (name: string, value: string | undefined) =>
    value ? active('value', { name, value }) : name;
  const items: ActiveFilterItem[] = [
    ...(filters.q ? [chip('q', named(active('search'), filters.q), { q: undefined })] : []),
    ...(filters.kind ? [chip('kind', t(filters.kind), { kind: undefined })] : []),
    ...(filters.remote ? [chip('remote', t('remoteLabel'), { remote: undefined })] : []),
    ...(filters.location
      ? [chip('location', named(t('location'), filters.location), { location: undefined })]
      : []),
    ...(filters.departmentId
      ? [
          chip(
            'department',
            named(
              t('department'),
              options.departments.find((d) => d.id === filters.departmentId)?.name,
            ),
            { departmentId: undefined },
          ),
        ]
      : []),
    ...(filters.sectorId
      ? [
          chip('sector', named(t('sector'), sectors.find((s) => s.id === filters.sectorId)?.name), {
            sectorId: undefined,
          }),
        ]
      : []),
    ...(filters.companyId || filters.organizationName
      ? [
          chip('company', named(t('company'), organization?.name ?? filters.organizationName), {
            companyId: undefined,
            organizationName: undefined,
          }),
        ]
      : []),
    ...(filters.withinDays !== undefined
      ? [
          chip(
            'withinDays',
            named(
              t('withinDays'),
              filters.withinDays === 0 ? t('today') : t('daysLeft', { count: filters.withinDays }),
            ),
            { withinDays: undefined },
          ),
        ]
      : []),
  ];

  // Az kullanılan alanlar iki yerde çizilir (geniş ekranda kartın içinde, telefonda alt sayfanın formunda); adlar aynıdır.
  const moreFields = (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label={t('department')}>
        {(props) => (
          <Select {...props} name="departmentId" defaultValue={filters.departmentId ?? ''}>
            <option value="">{t('all')}</option>
            {options.departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('sector')}>
        {(props) => (
          <Select {...props} name="sectorId" defaultValue={filters.sectorId ?? ''}>
            <option value="">{t('all')}</option>
            {sectors.map((sector) => (
              <option key={sector.id} value={sector.id}>
                {sector.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('company')}>
        {(props) => (
          <Select {...props} name="organization" defaultValue={organization?.key ?? ''}>
            <option value="">{t('all')}</option>
            {options.organizations.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('withinDays')}>
        {(props) => (
          <Select {...props} name="withinDays" defaultValue={filters.withinDays?.toString() ?? ''}>
            <option value="">{t('anyTime')}</option>
            <option value="0">{t('today')}</option>
            <option value="7">{t('sevenDays')}</option>
            <option value="14">{t('fourteenDays')}</option>
          </Select>
        )}
      </Field>
    </div>
  );
  // Kartta seçilenler "Ara" ve "Filtreleri uygula" ile de korunur (yonga ve konum kutusu form alanı değildir).
  const quickValues = (
    <>
      <input type="hidden" name="tur" value={sectionParam} />
      {filters.kind && <input type="hidden" name="kind" value={filters.kind} />}
      {filters.location && <input type="hidden" name="location" value={filters.location} />}
      {filters.remote && <input type="hidden" name="remote" value="true" />}
    </>
  );
  const openSheet = () => {
    setFilterEpoch((value) => value + 1);
    setOpen(true);
  };

  return (
    <>
      <SearchBar
        action="/ilanlar"
        className="mb-2 !p-2.5 sm:mb-4 sm:!p-4"
        label={t('search')}
        hint={t('searchPlaceholder')}
        error={queryError ? t('searchInvalid') : undefined}
        submitLabel={t('searchButton')}
        submitVariant={searchVariant}
        pendingReason={navigating ? t('loading') : undefined}
        onSubmit={() => setNavigating(true)}
        input={{
          name: 'q',
          value: query,
          onChange: (event) => {
            setQuery(event.target.value);
            setQueryError(false);
          },
          minLength: 2,
          maxLength: 100,
        }}
      >
        {quickValues}
        <div
          role="group"
          aria-label={t('quickFilters')}
          className="mt-2 flex min-w-0 flex-col gap-2 lg:mt-3 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-6"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span aria-hidden="true" className={GROUP_LABEL}>
              {t('kindShort')}
            </span>
            {kinds.map((kind) => (
              <QuickChip
                key={kind}
                className="min-w-11 justify-center"
                selected={filters.kind === kind}
                disabled={navigating}
                onClick={() => quickFilter({ kind: filters.kind === kind ? undefined : kind })}
              >
                {t(kind)}
              </QuickChip>
            ))}
            <span aria-hidden="true" className={`${GROUP_LABEL} lg:ml-4`}>
              {t('workMode')}
            </span>
            <QuickChip
              className="min-w-11 justify-center"
              selected={filters.remote === true}
              disabled={navigating}
              onClick={() => quickFilter({ remote: !filters.remote })}
            >
              {t('remoteLabel')}
            </QuickChip>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            {options.locations.length > 0 && (
              <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm font-semibold lg:flex-none">
                <label htmlFor={locationId} className="shrink-0 lg:text-fg-muted">
                  {t('location')}
                </label>
                <span className="relative flex min-w-0 flex-1">
                  <select
                    id={locationId}
                    className="min-h-11 w-full min-w-0 appearance-none truncate rounded-full border border-border-control bg-surface py-2 pr-8 pl-3 text-base text-fg lg:w-52"
                    value={filters.location ?? ''}
                    disabled={navigating}
                    onChange={(event) => quickFilter({ location: event.target.value || undefined })}
                  >
                    <option value="">{t('all')}</option>
                    {options.locations.map((location) => (
                      <option key={location.name} value={location.name}>
                        {location.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDownIcon
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-fg-muted"
                  />
                </span>
              </div>
            )}
            <Button
              variant="secondary"
              className="ml-auto shrink-0 whitespace-nowrap !px-3 !text-sm lg:hidden"
              onClick={openSheet}
            >
              {t('moreFilters')}
            </Button>
          </div>
        </div>
        <details
          className="group mt-3 hidden border-t border-border pt-1 lg:block"
          open={Boolean(
            filters.departmentId ||
            filters.sectorId ||
            filters.companyId ||
            filters.organizationName ||
            filters.withinDays !== undefined,
          )}
        >
          <summary className="press-control inline-flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-primary">
            {t('moreFilters')}
            <ChevronDownIcon
              aria-hidden="true"
              className="group-open:rotate-180 motion-safe:transition-transform"
            />
          </summary>
          <div className="mt-2">
            {moreFields}
            <Button type="submit" variant="secondary" className="mt-4">
              {t('applyFilters')}
            </Button>
          </div>
        </details>
      </SearchBar>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t('moreFilters')}
        footer={
          <>
            <Button type="submit" form={filterFormId} loading={navigating}>
              {t('applyFilters')}
            </Button>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
          </>
        }
      >
        <form
          ref={omitEmptyFields}
          id={filterFormId}
          key={filterEpoch}
          action="/ilanlar"
          onSubmit={() => setNavigating(true)}
        >
          <input type="hidden" name="q" value={query} />
          {quickValues}
          {moreFields}
        </form>
      </Sheet>
      <ActiveFilters
        items={items}
        clear={{ href: `/ilanlar?tur=${sectionParam}` }}
        className="mb-2 sm:mb-4"
      />
    </>
  );
}
