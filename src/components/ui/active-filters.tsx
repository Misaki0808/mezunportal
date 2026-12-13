'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { captureFocus, rescueFocus } from './focus-rescue';
import { CloseIcon } from './icons';

/** Kaldırma ya adres değiştirir (`href`) ya da çağırana iş verir (`onRemove`). */
type Removal = { href: string; onRemove?: never } | { href?: never; onRemove: () => void };

export type ActiveFilterItem = { key: string; label: string } & Removal;

export type ActiveFiltersProps = {
  items: readonly ActiveFilterItem[];
  clear: { href: string; onClear?: never } | { href?: never; onClear: () => void };
  /** Dış boşluk çağırandan gelir; bileşen kendi marjını koymaz. */
  className?: string;
};

// Kaldırılan etiket sayfadan kalkar: klavye odağı `BODY`'ye düşmesin (docs/design.md "Erişilebilirlik kapısı").
const keepFocus = () => void rescueFocus(captureFocus());

const CHIP =
  'press-control inline-flex min-h-11 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-primary bg-primary-soft py-1 pr-2.5 pl-3 text-sm sm:gap-2 sm:pr-3 sm:pl-4 font-semibold text-on-primary-soft focus-visible:outline-2 focus-visible:outline-primary';
const CLEAR =
  'press-control inline-flex min-h-11 items-center rounded-control px-2 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary';

/**
 * Seçili süzgeç etiketleri + "Filtreleri temizle" (liste ekranlarının ortak satırı). Etiketin tamamı kaldırma denetimidir
 * (telefonda büyük hedef); görünen metin değerin kendisidir, erişilebilir ad "… filtresini kaldır" der. Seçili süzgeç yoksa
 * hiçbir şey çizilmez.
 */
export function ActiveFilters({ items, clear, className }: ActiveFiltersProps) {
  const t = useTranslations('ui.activeFilters');
  if (items.length === 0) return null;
  return (
    <div
      role="group"
      aria-label={t('label')}
      className={`flex min-w-0 flex-wrap items-center gap-2${className ? ` ${className}` : ''}`}
    >
      {items.map((item) => {
        const content = (
          <>
            {/* Uzun değer dar ekranda kısalır; tam metin başlıkta ve erişilebilir adda durur. */}
            <span className="min-w-0 truncate" title={item.label}>
              {item.label}
            </span>
            <CloseIcon width={16} height={16} className="shrink-0" />
          </>
        );
        const name = t('remove', { label: item.label });
        return item.href !== undefined ? (
          <Link
            key={item.key}
            href={item.href}
            aria-label={name}
            className={CHIP}
            onClick={keepFocus}
          >
            {content}
          </Link>
        ) : (
          <button
            key={item.key}
            type="button"
            aria-label={name}
            className={CHIP}
            onClick={() => {
              keepFocus();
              item.onRemove();
            }}
          >
            {content}
          </button>
        );
      })}
      {clear.href !== undefined ? (
        <Link href={clear.href} className={CLEAR} onClick={keepFocus}>
          {t('clear')}
        </Link>
      ) : (
        <button
          type="button"
          className={CLEAR}
          onClick={() => {
            keepFocus();
            clear.onClear();
          }}
        >
          {t('clear')}
        </button>
      )}
    </div>
  );
}
