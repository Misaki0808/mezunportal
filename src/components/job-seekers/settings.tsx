'use client';
import { useHydrated } from '@/hooks/use-hydrated';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { AccountFrameView } from '@/components/account/account-frame';
import { Button, Checkbox, Select, Switch, ActionBar } from '@/components/ui';
import { recordConsents } from '@/server/actions/privacy';
import { setSeekerSettings } from '@/server/actions/job-seekers';
import type { SeekerSettings, SeekerTermSeason } from '@/contracts/job-seekers';
import { SeekerCardView } from './card';

export function SeekerSettingsScreen({ initial }: { initial: SeekerSettings }) {
  const hydrated = useHydrated();
  const t = useTranslations('seekers');
  const errors = useTranslations('errors.codes');
  const frame = useTranslations('accountFrame');
  const [data, setData] = useState(initial);
  const [visible, setVisible] = useState(initial.seekingInternship);
  const [agree, setAgree] = useState(initial.consent.granted);
  const [companyAgree, setCompanyAgree] = useState(initial.companyConsent.granted);
  const [year, setYear] = useState(initial.termYear?.toString() ?? '');
  const [season, setSeason] = useState<SeekerTermSeason | ''>(initial.termSeason ?? '');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  function save() {
    setError('');
    setSaved(false);
    if (visible && !agree) {
      setError(t('consentRequired'));
      return;
    }
    if (!!year !== !!season) {
      setError(t('termPair'));
      return;
    }
    start(async () => {
      try {
        // Geri alma önce yazılır: başka bir işlem başarısız olsa bile firma erişimi kapanır.
        if (!companyAgree && data.companyConsent.granted) {
          const revoked = await recordConsents({
            decisions: [
              {
                documentType: 'JOB_SEEKER_COMPANY_VISIBILITY',
                version: data.companyConsent.currentVersion,
                granted: false,
              },
            ],
          });
          if (!revoked.ok) {
            setError(errors(revoked.errorCode));
            return;
          }
          setData((current) => ({
            ...current,
            companyConsent: { ...current.companyConsent, granted: false },
          }));
        }
        if (visible && !data.consent.granted) {
          const consent = await recordConsents({
            decisions: [
              {
                documentType: 'JOB_SEEKER_VISIBILITY',
                version: data.consent.currentVersion,
                granted: true,
              },
            ],
          });
          if (!consent.ok) {
            setError(errors(consent.errorCode));
            return;
          }
        }
        const result = await setSeekerSettings({
          seekingInternship: visible,
          termYear: year ? Number(year) : null,
          termSeason: season || null,
        });
        if (!result.ok) {
          setError(errors(result.errorCode));
          return;
        }
        if (visible && companyAgree && !data.companyConsent.granted) {
          const consent = await recordConsents({
            decisions: [
              {
                documentType: 'JOB_SEEKER_COMPANY_VISIBILITY',
                version: data.companyConsent.currentVersion,
                granted: true,
              },
            ],
          });
          if (!consent.ok) {
            setData(result.data);
            setError(errors(consent.errorCode));
            return;
          }
        }
        if (!visible && data.consent.granted) {
          const revoked = await recordConsents({
            decisions: [
              {
                documentType: 'JOB_SEEKER_VISIBILITY',
                version: data.consent.currentVersion,
                granted: false,
              },
            ],
          });
          if (!revoked.ok) {
            setData(result.data);
            setError(errors(revoked.errorCode));
            return;
          }
        }
        setData({
          ...result.data,
          consent: { ...result.data.consent, granted: visible },
          companyConsent: {
            ...result.data.companyConsent,
            granted: visible ? companyAgree : result.data.companyConsent.granted,
          },
        });
        setAgree(visible);
        setSaved(true);
      } catch {
        setError(errors('SERVER_UNEXPECTED'));
      }
    });
  }
  return (
    <AccountFrameView
      eyebrow={frame('eyebrow')}
      backLabel={frame('back')}
      title={t('settingsTitle')}
      description={t('settingsDescription')}
      width="max-w-2xl"
    >
      {/* Çerçeve çocukları `space-y-5` ile dizer; işaret kabı aynı aralığı taşır (görünüm değişmez). */}
      <div data-hydrated={hydrated ? 'true' : undefined} className="space-y-5">
        <div className="rounded-card border border-border p-5">
          <Switch
            label={t('visibility')}
            description={t('visibilityHint')}
            checked={visible}
            disabled={pending}
            onChange={(e) => {
              setVisible(e.target.checked);
              setSaved(false);
            }}
          />
        </div>
        {visible && (
          <div className="space-y-4 rounded-card border border-border p-5">
            <h2 className="font-semibold">{t('consentTitle')}</h2>
            <p className="text-fg-muted">{t('consentText')}</p>
            <Link
              className="inline-flex min-h-11 items-center font-semibold text-primary underline"
              href="/hukuki/staj-arayan-gorunurlugu"
            >
              {t('consentLink')}
            </Link>
            <Checkbox
              label={t('consentAgree')}
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
            />
          </div>
        )}
        {visible && (
          <div className="space-y-3 rounded-card border border-border p-5">
            <Checkbox
              label={t('companyVisibility')}
              checked={companyAgree}
              onChange={(event) => {
                setCompanyAgree(event.target.checked);
                setSaved(false);
              }}
            />
            <p className="text-fg-muted">{t('companyVisibilityHint')}</p>
            <Link
              className="inline-flex min-h-11 items-center font-semibold text-primary underline"
              href="/hukuki/firma-aday-gorunurlugu"
            >
              {t('companyConsentLink')}
            </Link>
          </div>
        )}
        <div className="space-y-3 rounded-card border border-border p-5">
          <h2 className="font-semibold">{t('termTitle')}</h2>
          <p className="text-sm text-fg-muted">{t('termHint')}</p>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span>{t('year')}</span>
              <Select value={year} onChange={(e) => setYear(e.target.value)}>
                <option value="">{t('anyYear')}</option>
                {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() + i).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </label>
            <label className="space-y-1">
              <span>{t('season')}</span>
              <Select
                value={season}
                onChange={(e) => setSeason(e.target.value as SeekerTermSeason | '')}
              >
                <option value="">{t('anySeason')}</option>
                {(['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'] as const).map((s) => (
                  <option key={s} value={s}>
                    {t(`seasons.${s}`)}
                  </option>
                ))}
              </Select>
            </label>
          </div>
        </div>
        <section aria-labelledby="preview-title" className="space-y-3">
          <h2 id="preview-title" className="text-xl font-semibold">
            {t('previewTitle')}
          </h2>
          <p className="text-fg-muted">{t('previewDescription')}</p>
          {data.preview ? (
            <SeekerCardView card={data.preview} />
          ) : (
            <p>
              {t('previewEmpty')}{' '}
              <Link className="text-primary underline" href="/profil">
                {t('editProfile')}
              </Link>
            </p>
          )}
          <p className="text-sm text-fg-muted">{t('viewCount', { count: data.viewCount })}</p>
        </section>
        {/* Mesajlar Kaydet'in yanında durur: sayfa uzun, çubuk ekrana yapışık; altta kalan bir mesaj telefonda görünmezdi. */}
        <ActionBar className="space-y-3 rounded-control bg-bg py-3">
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          {saved && (
            <p role="status" className="text-on-success-soft">
              {t('saved')}
            </p>
          )}
          <Button className="w-full" loading={pending} onClick={save}>
            {t('save')}
          </Button>
        </ActionBar>
      </div>
    </AccountFrameView>
  );
}
