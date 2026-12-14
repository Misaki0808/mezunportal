'use client';

import { useId, useSyncExternalStore } from 'react';
import type { ComponentProps, FormEvent, ReactNode } from 'react';

import { AlertIcon, Button, Input, cn } from '@/components/ui';
import { useHydrated } from '@/hooks/use-hydrated';

import { omitEmptyFields } from './omit-empty-fields';

type InputPassThrough = Omit<
  ComponentProps<typeof Input>,
  'type' | 'id' | 'aria-describedby' | 'invalid' | 'placeholder' | 'className'
>;

type Props = {
  /** Görünmez ama ekran okuyucunun okuduğu alan adı ("Deneyim ara"). */
  label: string;
  /** Ne yazılabileceğinin ipucu: yer tutucuda görünür ve ekran okuyucuya açıklama olarak verilir (ayrı satır kaplamaz). */
  hint?: string;
  /** Daha geniş arama alanı olan sm ve üstünde görünen yer tutucu. */
  wideHint?: string;
  /** Dar yer tutucu kısaltıldığında ekran okuyucuya verilen tam arama ipucu. */
  accessibleHint?: string;
  submitLabel: string;
  submitVariant?: ComponentProps<typeof Button>['variant'];
  /** Alanın altında, alanla ilişkili (`aria-describedby`) ve canlı bölgede gösterilen hata. */
  error?: string;
  /** Satırın sonuna, "Ara"nın yanına girer (örn. telefonda "Filtreler" düğmesi). */
  trailing?: ReactNode;
  /**
   * Satır sonundaki öğe UZAMIŞSA (etkin filtre sayısıyla "Filtreler (3)") `true`: girdi en az 10 rem (160 px) kalır, sığmayan
   * düğme alt satıra iner (360 px'te girdi 105 px'e düşüyordu). Varsayılan `false`: girdi en az 7,5 rem (120 px) kalır. 360 px'te
   * girdi 127-135 px olur ve satır TEK kalır; 10 rem alt sınırı filtre yokken de düğmeyi alt satıra itip mobil ilk ekrandaki
   * sonuçları aşağı kaydırırdı (`/ilanlar` 360 px). 320 px'te girdi 87-95 px'e düşer ("ornek" yerli temizle düğmesiyle sığmaz):
   * 120 px'in altına inince "Filtreler" alt satıra geçer, girdi geniş kalır.
   */
  wideTrailing?: boolean;
  /**
   * Gönderim sürerken verilir: "Ara" GERÇEKTEN `disabled` olur (çift gönderim yok) ve `aria-busy` taşır; sebep ("… yükleniyor")
   * satırı kaplamasın diye görünmez bir öğeye yazılır ve düğmeye `aria-describedby` ile bağlanır.
   */
  pendingReason?: string;
  action?: string;
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /** Dış boşluk çağırandan gelir (`mt-6`, `mb-4`…): bileşen kendi marjını koymaz, çünkü `cn` çakışan sınıfı ayıklamaz. */
  className?: string;
  /** Aynı formun içinde, arama satırının altına girer (örn. masaüstünde açılan süzgeç alanları: `q` ile birlikte gönderilir). */
  children?: ReactNode;
  /** Girdiye geçen alanlar: `name`, `value`/`defaultValue`, `onChange`, `maxLength`, `autoComplete`… */
  input: InputPassThrough;
};

const wideSearch = () => window.matchMedia?.('(min-width: 40rem)');
const narrowSearch = () => false;
const subscribeNarrowSearch = () => () => {};
function subscribeWideSearch(onChange: () => void) {
  const media = wideSearch();
  media?.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}
const isWideSearch = () => wideSearch()?.matches ?? false;

/**
 * Dizin ve arama ekranlarının ORTAK tek satırlık arama bloğu (`/ilanlar`, `/deneyimler`, `/sirketler`): `[ara] [Ara] [Filtreler]`.
 * Etiket görünmez (yer tutucu ipucu verir), ipucu ayrı satır kaplamaz: telefonda ilk ekranın üst yarısı sonuçlara kalır. Etiket
 * yine de vardır (`label.sr-only`): yer tutucu etiketin yerini tutmaz. Satır sarabilir (`wideTrailing` ile): filtre
 * uygulanmışken uzayan "Filtreler (3)" düğmesi gerekirse alt satıra iner, girdi geniş kalır.
 */
export function SearchBar({
  label,
  hint,
  wideHint,
  accessibleHint = hint,
  submitLabel,
  submitVariant,
  error,
  trailing,
  wideTrailing = false,
  pendingReason,
  action,
  onSubmit,
  className,
  children,
  input,
}: Props) {
  const baseId = useId();
  const hydrated = useHydrated();
  const wide = useSyncExternalStore(
    wideHint ? subscribeWideSearch : subscribeNarrowSearch,
    wideHint ? isWideSearch : narrowSearch,
    narrowSearch,
  );
  const inputId = `${baseId}-input`;
  const hintId = `${baseId}-hint`;
  const errorId = `${baseId}-error`;
  const pendingId = `${baseId}-pending`;
  const describedBy =
    [accessibleHint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <form
      ref={omitEmptyFields}
      role="search"
      action={action}
      data-hydrated={hydrated ? 'true' : undefined}
      onSubmit={onSubmit}
      className={cn('rounded-card border border-border bg-surface p-3 shadow-sm sm:p-5', className)}
    >
      <div className="flex flex-wrap gap-2">
        <label htmlFor={inputId} className="sr-only">
          {label}
        </label>
        <Input
          {...input}
          id={inputId}
          type="search"
          placeholder={wide ? wideHint : hint}
          aria-describedby={describedBy}
          invalid={error ? true : undefined}
          className={cn(wideTrailing ? 'min-w-40' : 'min-w-30', 'flex-1')}
        />
        <Button
          type="submit"
          variant={submitVariant}
          className="shrink-0 whitespace-nowrap"
          loading={Boolean(pendingReason)}
          {...(pendingReason
            ? { disabled: true as const, disabledReasonId: pendingId }
            : { disabled: false as const })}
        >
          {submitLabel}
        </Button>
        {trailing}
      </div>
      {children}
      {pendingReason && (
        <span id={pendingId} className="sr-only">
          {pendingReason}
        </span>
      )}
      {accessibleHint && (
        <span id={hintId} className="sr-only">
          {accessibleHint}
        </span>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-2 flex items-start gap-1.5 text-sm text-danger">
          <AlertIcon className="mt-0.5 shrink-0" width={16} height={16} />
          <span>{error}</span>
        </p>
      )}
    </form>
  );
}
