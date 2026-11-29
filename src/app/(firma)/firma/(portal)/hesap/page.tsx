import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export default async function CompanyAccountPage() {
  const t = await getTranslations('companyAccount');
  const links = [
    { href: '/hesap/gizlilik', label: t('privacy') },
    { href: '/hesap/veriler', label: t('downloadData') },
    { href: '/hesap/hesabi-sil', label: t('deleteAccount') },
    { href: '/cikis', label: t('signOut') },
  ];
  return (
    <main className="mx-auto max-w-4xl space-y-5 p-5">
      <h1 className="text-2xl font-bold">{t('accountTitle')}</h1>
      <ul className="space-y-3">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              className="press-row block rounded-card border border-border bg-surface p-5"
              href={link.href}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
