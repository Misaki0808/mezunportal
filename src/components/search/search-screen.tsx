'use client';

import { userTextLength } from '@/lib/user-text';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  APPLICATION_CHANNELS,
  EXPERIENCE_PAY,
  EXPERIENCE_TYPES,
  TERM_SEASONS,
} from '@/contracts/experience';
import {
  searchExperiencesSchema,
  searchFilterToParams,
  type SearchExperiencesInput,
  type SearchPage,
} from '@/contracts/search';
import { FilterShell, type ActiveFilter } from '@/components/directory/filter-shell';
import { QuickChip } from '@/components/directory/quick-chip';
import { SearchBar } from '@/components/directory/search-bar';
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Pagination,
  Select,
  buttonClasses,
} from '@/components/ui';

type Filter = SearchExperiencesInput;
type Props = {
  filter: Filter;
  results: SearchPage;
  sectors: { id: string; name: string }[];
};
const mobileQuickTypes = new Set<(typeof EXPERIENCE_TYPES)[number]>([
  'INTERNSHIP',
  'ERASMUS',
  'DAILY_LIFE',
]);

function toggleType(types: Filter['types'], value: (typeof EXPERIENCE_TYPES)[number]) {
  const selected = types ?? [];
  if (!selected.includes(value)) return [...selected, value];
  const remaining = selected.filter((type) => type !== value);
  return remaining.length ? remaining : undefined;
}

export function SearchScreen({ filter, results, sectors }: Props) {
  const t = useTranslations('search');
  const companies = useTranslations('companies');
  const directory = useTranslations('directory');
  const router = useRouter();
  const [draft, setDraft] = useState<Filter>(filter);
  const [invalid, setInvalid] = useState(false);
  const [pending, startTransition] = useTransition();
  const href = (next: Filter) => {
    const params = searchFilterToParams(next).toString();
    return `/deneyimler${params ? `?${params}` : ''}`;
  };
  /** Geçerliyse URL'e yazar (`true`); geçersizse alan hatasını gösterir ve `false` döner (alt sayfa açık kalır). */
  function go(next: Filter): boolean {
    if (pending) return false;
    const parsed = searchExperiencesSchema.safeParse(next);
    if (!parsed.success) {
      setInvalid(true);
      return false;
    }
    setInvalid(false);
    startTransition(() => router.push(href(parsed.data)));
    return true;
  }
  const update = (next: Partial<Filter>) =>
    setDraft((previous) => ({ ...previous, ...next, page: 1 }));
  const chips = [
    ...(filter.types ?? []).map((value) => ({
      key: `type-${value}`,
      label: t(`types.${value}`),
      remove: { types: filter.types?.filter((v) => v !== value) },
    })),
    ...(filter.channels ?? []).map((value) => ({
      key: `channel-${value}`,
      label: t(`channels.${value}`),
      remove: { channels: filter.channels?.filter((v) => v !== value) },
    })),
    ...(filter.company
      ? [{ key: 'company', label: filter.company, remove: { company: undefined } }]
      : []),
    ...(filter.sectorId
      ? [
          {
            key: 'sector',
            label: sectors.find((s) => s.id === filter.sectorId)?.name ?? filter.sectorId,
            remove: { sectorId: undefined },
          },
        ]
      : []),
    ...(filter.termYear
      ? [{ key: 'year', label: String(filter.termYear), remove: { termYear: undefined } }]
      : []),
    ...(filter.termSeason
      ? [
          {
            key: 'season',
            label: t(`seasons.${filter.termSeason}`),
            remove: { termSeason: undefined },
          },
        ]
      : []),
    ...(filter.pay
      ? [{ key: 'pay', label: t(`payments.${filter.pay}`), remove: { pay: undefined } }]
      : []),
  ];
  const active: ActiveFilter[] = chips.map((chip) => ({
    key: chip.key,
    label: chip.label,
    onRemove: () => go({ ...filter, ...chip.remove, page: 1 }),
  }));
  // Filtre ya da arama sözcüğü yoksa boş sonuç "filtre" değil "henüz kimse paylaşmadı" demektir.
  const searched = active.length > 0 || Boolean(filter.q?.trim());
  // Aralık dışı sayfa: kayıt var ama bu sayfa boş. "Henüz yok" ya da "0 sonuç" demek yanlış olur (toplam pencere sayımıyla 0 gelir).
  const outOfRange = results.items.length === 0 && results.page > 1;
  const filters = (
    <div className="flex flex-col gap-5">
      <fieldset className="min-w-0">
        <legend className="text-sm font-semibold text-fg">{t('type')}</legend>
        <div className="grid gap-x-4 sm:grid-cols-2">
          {EXPERIENCE_TYPES.map((value) => (
            <Checkbox
              key={value}
              label={t(`types.${value}`)}
              checked={draft.types?.includes(value) ?? false}
              onChange={() => update({ types: toggleType(draft.types, value) })}
            />
          ))}
        </div>
      </fieldset>
      <Field
        label={t('company')}
        error={
          invalid && draft.company && userTextLength(draft.company) < 2 ? t('invalid') : undefined
        }
      >
        {(props) => (
          <Input
            {...props}
            value={draft.company ?? ''}
            onChange={(e) => update({ company: e.target.value || undefined })}
            maxLength={100}
          />
        )}
      </Field>
      {sectors.length > 0 ? (
        <Field label={t('sector')}>
          {(props) => (
            <Select
              {...props}
              value={draft.sectorId ?? ''}
              onChange={(e) => update({ sectorId: e.target.value || undefined })}
            >
              <option value="">{t('all')}</option>
              {sectors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : (
        <p className="text-sm text-fg-muted">{t('noSectors')}</p>
      )}
      <Field label={t('channel')}>
        {(props) => (
          <Select
            {...props}
            value={draft.channels?.[0] ?? ''}
            onChange={(e) =>
              update({
                channels: e.target.value
                  ? [e.target.value as (typeof APPLICATION_CHANNELS)[number]]
                  : undefined,
              })
            }
          >
            <option value="">{t('all')}</option>
            {APPLICATION_CHANNELS.map((v) => (
              <option key={v} value={v}>
                {t(`channels.${v}`)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field
        label={t('year')}
        error={
          invalid &&
          draft.termYear !== undefined &&
          (draft.termYear < 1900 || draft.termYear > 2100 || !Number.isInteger(draft.termYear))
            ? t('yearInvalid')
            : undefined
        }
      >
        {(props) => (
          <Input
            {...props}
            inputMode="numeric"
            type="number"
            min={1900}
            max={2100}
            value={draft.termYear ?? ''}
            onChange={(e) =>
              update({ termYear: e.target.value ? Number(e.target.value) : undefined })
            }
          />
        )}
      </Field>
      <Field label={t('season')}>
        {(props) => (
          <Select
            {...props}
            value={draft.termSeason ?? ''}
            onChange={(e) =>
              update({ termSeason: (e.target.value || undefined) as Filter['termSeason'] })
            }
          >
            <option value="">{t('all')}</option>
            {TERM_SEASONS.map((v) => (
              <option key={v} value={v}>
                {t(`seasons.${v}`)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t('pay')}>
        {(props) => (
          <Select
            {...props}
            value={draft.pay ?? ''}
            onChange={(e) => update({ pay: (e.target.value || undefined) as Filter['pay'] })}
          >
            <option value="">{t('all')}</option>
            {EXPERIENCE_PAY.map((v) => (
              <option key={v} value={v}>
                {t(`payments.${v}`)}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
  return (
    <div className="w-full max-w-6xl">
      <PageHeader eyebrow={t('eyebrow')} title={t('title')} description={t('description')}>
        {/* Tek kapsayıcı: dar ekranda (320 px) ikinci düğme alt satıra sarınca soldan hizalı kalır (`ml-2` onu 8 px içeri iterdi). */}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/deneyimlerim" className={buttonClasses({ variant: 'secondary' })}>
            {t('mine')}
          </Link>
          <Link href="/sirketler" className={buttonClasses({ variant: 'secondary' })}>
            {companies('title')}
          </Link>
        </div>
      </PageHeader>
      <p className="mt-4 max-w-prose rounded-card bg-primary-soft p-4 text-base text-on-primary-soft">
        {t('encourage')}
      </p>
      <FilterShell
        search={(filtersButton) => (
          <SearchBar
            className="mt-6"
            label={t('query')}
            hint={t('queryHint')}
            submitLabel={t('submit')}
            pendingReason={pending ? t('loading') : undefined}
            error={invalid && draft.q && userTextLength(draft.q) < 2 ? t('invalid') : undefined}
            trailing={filtersButton}
            wideTrailing={active.length > 0}
            onSubmit={(event) => {
              event.preventDefault();
              go({ ...draft, page: 1 });
            }}
            input={{
              maxLength: 100,
              value: draft.q ?? '',
              onChange: (e) => update({ q: e.target.value || undefined, sort: undefined }),
            }}
          />
        )}
        quick={EXPERIENCE_TYPES.map((value) => {
          const selected = filter.types?.includes(value) ?? false;
          return (
            <QuickChip
              key={value}
              selected={selected}
              className={mobileQuickTypes.has(value) ? undefined : 'max-lg:hidden'}
              disabled={pending}
              onClick={() => {
                go({
                  ...filter,
                  q: draft.q?.trim() || undefined,
                  types: toggleType(filter.types, value),
                  page: 1,
                });
              }}
            >
              {t(`types.${value}`)}
            </QuickChip>
          );
        })}
        active={active}
        total={results.total}
        hideCount={(!searched && results.total === 0) || outOfRange}
        pending={pending}
        onApply={() => go({ ...draft, page: 1 })}
        onReset={() => setDraft(filter)}
        onClear={() => go({ q: filter.q, page: 1 })}
        results={
          outOfRange ? (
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
          ) : results.items.length === 0 && !searched ? (
            <EmptyState
              title={t('emptyNoneTitle')}
              description={t('emptyNoneDescription')}
              action={
                <Link href="/deneyim/yeni" className={buttonClasses()}>
                  {t('write')}
                </Link>
              }
            />
          ) : results.items.length === 0 ? (
            <EmptyState
              title={t('emptyTitle')}
              description={t('emptyDescription')}
              action={
                <div className="flex flex-col gap-3">
                  <Button variant="secondary" onClick={() => go({})}>
                    {t('clear')}
                  </Button>
                  <Link href="/deneyim/yeni" className={buttonClasses({ variant: 'secondary' })}>
                    {t('write')}
                  </Link>
                </div>
              }
            />
          ) : (
            <ul className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {results.items.map((item) => (
                <li
                  key={item.id}
                  className="flex min-w-0 flex-col rounded-card border border-border bg-surface p-5 shadow-card"
                >
                  <div className="flex flex-wrap gap-2">
                    <Badge tone="category">{t(`types.${item.type}`)}</Badge>
                    {item.termYear && <Badge>{String(item.termYear)}</Badge>}
                  </div>
                  <h2
                    id={`result-title-${item.id}`}
                    className="mt-3 break-words text-xl font-semibold"
                  >
                    {item.companyId ? (
                      <Link
                        className="inline-flex min-h-11 items-center underline decoration-border-control underline-offset-4"
                        href={`/sirketler/${item.companyId}`}
                      >
                        {item.organizationName ?? item.departmentName}
                      </Link>
                    ) : (
                      (item.organizationName ?? item.departmentName)
                    )}
                  </h2>
                  <p className="mt-1 text-sm text-fg-muted">
                    {item.isAnonymous ? t('anonymous') : t('by', { name: item.author.displayName })}
                  </p>
                  <p className="mt-1 text-sm text-fg-muted">{item.departmentName}</p>
                  {item.snippet && (
                    <p
                      id={`result-snippet-${item.id}`}
                      className="mt-4 line-clamp-5 whitespace-pre-line break-words"
                    >
                      {item.snippet}
                    </p>
                  )}
                  <div className="mt-auto pt-4">
                    <Link
                      className={buttonClasses({ variant: 'secondary' })}
                      href={`/deneyim/${item.id}`}
                      id={`result-open-${item.id}`}
                      aria-labelledby={`result-open-${item.id} result-title-${item.id}${item.snippet ? ` result-snippet-${item.id}` : ''}`}
                    >
                      {t('open')}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )
        }
        pagination={
          <Pagination
            className="mt-6"
            page={results.page}
            pageCount={Math.ceil(results.total / results.pageSize)}
            hrefFor={(page) => href({ ...filter, page })}
          />
        }
      >
        {filters}
      </FilterShell>
    </div>
  );
}
