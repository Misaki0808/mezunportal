'use client';
import { useHydrated } from '@/hooks/use-hydrated';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ConsentState } from '@/contracts/privacy';
import { recordConsentsSchema } from '@/contracts/privacy';
import { recordConsents } from '@/server/actions/privacy';
import { ActionBar, Badge, Button, Card, Checkbox, FileTextIcon } from '@/components/ui';
import { usePrivacyForm } from './form-state';

export const LEGAL_PATHS = {
  PRIVACY_NOTICE: '/hukuki/aydinlatma',
  TERMS_OF_USE: '/hukuki/kullanim-sartlari',
  CROSS_BORDER_TRANSFER: '/hukuki/yurt-disi-aktarim',
  JOB_SEEKER_VISIBILITY: '/hukuki/staj-arayan-gorunurlugu',
  JOB_SEEKER_COMPANY_VISIBILITY: '/hukuki/firma-aday-gorunurlugu',
  PROFILE_PHOTO_VISIBILITY: '/hukuki/profil-fotografi',
} as const;
/** "Staj arıyorum" rızası bu genel onay ekranında SORULMAZ: kendi ayar ekranında (anlamlı önizlemeyle) istenir (P2-06). */
const SEPARATE_CONSENTS = [
  'JOB_SEEKER_VISIBILITY',
  'JOB_SEEKER_COMPANY_VISIBILITY',
  'PROFILE_PHOTO_VISIBILITY',
] as const;
export function ConsentForm({
  state,
  returnTo = null,
}: {
  state: ConsentState;
  returnTo?: string | null;
}) {
  const hydrated = useHydrated();
  const t = useTranslations('privacyScreens.consent');
  const common = useTranslations('privacyScreens.common');
  const router = useRouter();
  const form = usePrivacyForm();
  const documents = state.documents.filter(
    (d) => !(SEPARATE_CONSENTS as readonly string[]).includes(d.documentType),
  );
  const [choices, setChoices] = useState(() =>
    Object.fromEntries(
      documents.map((d) => [
        d.documentType,
        d.lastDecision?.version === d.currentVersion && d.lastDecision.granted,
      ]),
    ),
  );
  const [missing, setMissing] = useState<string[]>([]);
  const fields = useRef<Record<string, HTMLInputElement | null>>({});
  return (
    <form
      data-hydrated={hydrated ? 'true' : undefined}
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (form.busy) return;
        const absent = documents
          .filter((d) => d.required && !choices[d.documentType])
          .map((d) => d.documentType);
        setMissing(absent);
        if (absent.length) {
          fields.current[absent[0] ?? '']?.focus();
          return;
        }
        const input = form.parse(recordConsentsSchema, {
          decisions: documents.map((d) => ({
            documentType: d.documentType,
            version: d.currentVersion,
            granted: !!choices[d.documentType],
          })),
        });
        if (input)
          void form.run(
            () => recordConsents(input),
            () => {
              // Yeni kullanıcının sıradaki adımı (doğrulama, başlangıç) ana sayfada kart olarak yazılıdır; hesap ayarları sayfası değil.
              if (state.blocking) router.replace(returnTo ?? '/');
              router.refresh();
            },
            t('saved'),
          );
      }}
    >
      {/* Taslak uyarısı kalır ama sakindir: uyarı rengi değil, ikincil bilgi (kart 561). */}
      <p className="rounded-control border border-border bg-surface-strong px-4 py-3 text-sm text-fg-muted">
        {t('draft')}
      </p>
      {documents.map((d) => (
        <Card key={d.documentType} className="space-y-4">
          {/* Her metin tek blok: başlık + rozet(lar), belirgin "Metni oku", onay kutusu; sürüm küçük ve ikincil. */}
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-lg leading-snug font-semibold">{t(d.documentType)}</h2>
            <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
              <Badge tone={d.required ? 'info' : 'neutral'}>
                {t(d.required ? 'required' : 'optional')}
              </Badge>
              {d.lastDecision && d.lastDecision.version !== d.currentVersion && (
                <Badge tone="warning">{t('updated')}</Badge>
              )}
            </div>
          </div>
          <Link
            href={LEGAL_PATHS[d.documentType]}
            aria-label={common('readNamed', { document: t(d.documentType) })}
            className="press-row inline-flex min-h-11 items-center gap-2 font-semibold text-primary underline underline-offset-4"
          >
            <FileTextIcon width={18} height={18} aria-hidden="true" />
            {common('read')}
          </Link>
          <Checkbox
            ref={(element) => {
              fields.current[d.documentType] = element;
            }}
            className="rounded-control border border-border px-3"
            label={t(
              d.documentType === 'PRIVACY_NOTICE'
                ? 'noticeRead'
                : d.required
                  ? 'accept'
                  : 'optionalAccept',
            )}
            checked={!!choices[d.documentType]}
            disabled={form.busy}
            onChange={(e) => {
              setChoices({ ...choices, [d.documentType]: e.target.checked });
              if (e.target.checked)
                setMissing((current) => current.filter((item) => item !== d.documentType));
            }}
            aria-invalid={missing.includes(d.documentType) || undefined}
            aria-describedby={
              missing.includes(d.documentType) ? `${d.documentType}-error` : undefined
            }
          />
          {!d.required && <p className="text-base text-fg-muted">{t('optionalHint')}</p>}
          {missing.includes(d.documentType) && (
            <p id={`${d.documentType}-error`} role="alert" className="text-base text-danger">
              {t(d.documentType === 'PRIVACY_NOTICE' ? 'noticeRequiredError' : 'requiredError')}
            </p>
          )}
          <p className="text-sm text-fg-muted">{t('version', { version: d.currentVersion })}</p>
        </Card>
      ))}
      {form.error && (
        <p role="alert" className="text-base text-danger">
          {form.error}
        </p>
      )}
      {form.failure?.errorCode === 'CONSENT_VERSION_OUTDATED' && (
        <Button variant="secondary" onClick={() => router.refresh()}>
          {common('retry')}
        </Button>
      )}
      {/* Kaydet listenin SONUNDA, akışta (sabit çubuk değil; kart 561). */}
      <ActionBar enabled={false} className="pt-2">
        <Button type="submit" size="lg" fullWidth loading={form.busy}>
          {form.busy ? common('saving') : t('submit')}
        </Button>
      </ActionBar>
    </form>
  );
}
