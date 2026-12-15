import type { ReactNode } from 'react';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { isCodedError } from '@/lib/errors';
import { requireVerifiedCompany } from '@/server/permissions/company';
import { BrandLogo } from '@/components/brand/logo';
import { KeyboardState } from '@/components/layout/keyboard-state';

export default async function CompanyLayout({ children }: { children: ReactNode }) {
  try {
    await requireVerifiedCompany('HOME');
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorState errorCode={isCodedError(error) ? error.code : 'SERVER_UNEXPECTED'} />;
  }
  const t = await getTranslations('companyAccount');
  const nav = await getTranslations('nav');
  const links = [
    { href: '/firma', label: t('homeTitle') },
    { href: '/firma/mentorlar', label: t('mentorsTitle') },
    { href: '/firma/adaylar', label: t('candidatesTitle') },
    { href: '/firma/havuz', label: t('havuzTitle') },
    { href: '/firma/deneyimler', label: t('experiencesTitle') },
    { href: '/firma/ilanlarim', label: t('postingsTitle') },
    { href: '/firma/talepler', label: t('requestsTitle') },
    { href: '/firma/hesap', label: t('accountTitle') },
  ];
  return (
    <div data-no-nav className="mx-auto flex max-w-7xl flex-col gap-4 p-4 lg:flex-row lg:gap-8">
      <KeyboardState />
      <aside className="shrink-0 rounded-card border border-border bg-surface p-4 text-fg lg:min-h-[calc(100dvh-2rem)] lg:w-60">
        <Link href="/firma" className="mb-4 inline-flex min-h-11 items-center">
          <BrandLogo className="h-7 w-auto" label={nav('brand')} />
        </Link>
        <nav aria-label={t('navigation')} className="flex flex-wrap gap-1 lg:flex-col">
          {links.map((link) => (
            <Link
              key={link.href}
              className="press-row inline-flex min-h-11 items-center rounded-control bg-surface px-3 py-2 font-medium text-fg"
              href={link.href}
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1 bg-bg pb-[var(--action-bar-h,0px)] text-fg lg:pb-0">
        {children}
      </div>
    </div>
  );
}
