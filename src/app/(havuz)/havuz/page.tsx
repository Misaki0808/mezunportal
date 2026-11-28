import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { Button, buttonClasses, EmptyState, ErrorState, Input, PageHeader } from '@/components/ui';
import { HavuzPagination } from '@/components/havuz/havuz-pagination';
import { HAVUZ_CATEGORIES, searchHavuzSchema } from '@/contracts/havuz';
import { havuzDepartmentOptions, searchHavuz } from '@/server/actions/havuz';

export const dynamic = 'force-dynamic';
type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
export default async function HavuzPage({ searchParams }: { searchParams: Promise<Params> }) {
  const raw = await searchParams;
  const candidate = {
    q: first(raw.q)?.trim() || undefined,
    category: first(raw.category) || undefined,
    departmentId: first(raw.departmentId) || undefined,
    sort: first(raw.sort) || 'RECENT',
    page: Number(first(raw.page) || 1),
  };
  const parsed = searchHavuzSchema.safeParse(candidate);
  const filter = parsed.success ? parsed.data : searchHavuzSchema.parse({});
  const [result, departments] = await Promise.all([searchHavuz(filter), havuzDepartmentOptions()]);
  if (!result.ok) return <ErrorState errorCode={result.errorCode} />;
  if (!departments.ok) return <ErrorState errorCode={departments.errorCode} />;
  const t = await getTranslations('havuz');
  const href = (overrides: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    const values = {
      q: filter.q,
      category: filter.category,
      departmentId: filter.departmentId,
      sort: filter.sort === 'POPULAR' ? filter.sort : undefined,
      ...overrides,
    };
    for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
    return `/havuz${params.size ? `?${params}` : ''}`;
  };
  return (
    <div className="flex w-full min-w-0 max-w-4xl flex-col gap-5">
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <Link href="/havuz/sor" className={buttonClasses({})}>
            {t('ask')}
          </Link>
        }
      />
      <nav aria-label={t('title')} className="flex flex-wrap gap-2">
        <Link
          aria-current={filter.sort === 'RECENT' ? 'page' : undefined}
          href={href({ sort: undefined, page: undefined })}
          className={buttonClasses({ variant: filter.sort === 'RECENT' ? 'primary' : 'secondary' })}
        >
          {t('latest')}
        </Link>
        <Link
          aria-current={filter.sort === 'POPULAR' ? 'page' : undefined}
          href={href({ sort: 'POPULAR', page: undefined })}
          className={buttonClasses({
            variant: filter.sort === 'POPULAR' ? 'primary' : 'secondary',
          })}
        >
          {t('popular')}
        </Link>
      </nav>
      <form
        method="get"
        action="/havuz"
        role="search"
        className="grid min-w-0 gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-2"
      >
        <label className="flex min-w-0 flex-col gap-1 sm:col-span-2">
          {t('search')}
          <Input name="q" type="search" defaultValue={filter.q ?? ''} />
        </label>
        <label className="flex min-w-0 flex-col gap-1">
          {t('category')}
          <select
            name="category"
            defaultValue={filter.category ?? ''}
            className="min-h-11 min-w-0 rounded-control border border-border bg-surface px-3 text-base"
          >
            <option value="">{t('categoryAll')}</option>
            {HAVUZ_CATEGORIES.map((category) => (
              <option value={category} key={category}>
                {t(`categories.${category}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1">
          {t('department')}
          <select
            name="departmentId"
            defaultValue={filter.departmentId ?? ''}
            className="min-h-11 min-w-0 rounded-control border border-border bg-surface px-3 text-base"
          >
            <option value="">{t('departmentAll')}</option>
            {departments.data.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
        </label>
        {filter.sort === 'POPULAR' && <input type="hidden" name="sort" value="POPULAR" />}
        <Button type="submit">{t('searchAction')}</Button>
      </form>
      {filter.departmentId && <p className="text-sm text-fg-muted">{t('archiveFilterNotice')}</p>}
      {result.data.items.length === 0 ? (
        <EmptyState
          title={filter.q ? t('emptySearch') : t('emptyTitle')}
          description={t('emptyDescription')}
        />
      ) : (
        <ul className="flex min-w-0 flex-col gap-3">
          {result.data.items.map((item) => (
            <li key={item.id}>
              <article className="flex min-w-0 flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
                <Link
                  href={`/havuz/${item.id}`}
                  className="text-lg font-semibold text-fg [overflow-wrap:anywhere]"
                >
                  {item.text}
                </Link>
                <p className="text-sm text-fg-muted">
                  {item.isArchive
                    ? t('archive')
                    : `${item.authorName ?? t('deletedAuthor')} · ${item.authorRole ? t(`roles.${item.authorRole}`) : ''} · ${item.departmentName}`}
                </p>
                <p className="text-sm text-fg-muted">
                  {t('interests', { count: item.interestCount })} ·{' '}
                  {t('answers', { count: item.answerCount })}
                </p>
                {item.status === 'WAITING' && (
                  <p className="text-sm text-fg-muted">{t('waiting')}</p>
                )}
                {item.status === 'REVIEW' && <p className="text-sm text-fg-muted">{t('review')}</p>}
                {item.status === 'REJECTED' && (
                  <p className="text-sm text-fg-muted">{t('rejected')}</p>
                )}
              </article>
            </li>
          ))}
        </ul>
      )}
      <HavuzPagination
        page={result.data.page}
        pageCount={Math.max(1, Math.ceil(result.data.total / result.data.pageSize))}
        query={href({ page: undefined }).split('?')[1] ?? ''}
      />
    </div>
  );
}
