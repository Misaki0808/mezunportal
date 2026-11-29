import type { ReactNode } from 'react';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { ErrorState } from '@/components/ui';
import { isCodedError } from '@/lib/errors';
import { requireVerifiedCompany } from '@/server/permissions/company';

export default async function CompanyLayout({ children }: { children: ReactNode }) {
  try {
    await requireVerifiedCompany('HOME');
  } catch (error) {
    unstable_rethrow(error);
    return <ErrorState errorCode={isCodedError(error) ? error.code : 'SERVER_UNEXPECTED'} />;
  }
  const t = await getTranslations('companyAccount');
  const links = [
    { href: '/firma', label: t('homeTitle') },
    { href: '/firma/mentorlar', label: t('mentorsTitle') },
    { href: '/firma/havuz', label: t('havuzTitle') },
    { href: '/firma/deneyimler', label: t('experiencesTitle') },
  ];
  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 p-4 lg:flex-row">
      <nav aria-label={t('navigation')} className="flex flex-wrap gap-2 lg:w-52 lg:flex-col">
        {links.map((link) => (
          <Link key={link.href} className="press-row rounded-control px-3 py-2" href={link.href}>
            {link.label}
          </Link>
        ))}
      </nav>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
