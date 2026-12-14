import { useTranslations } from 'next-intl';
import { type ReactNode, type RefObject, useId, useLayoutEffect, useRef, useState } from 'react';

import { ChevronLeftIcon, ChevronRightIcon } from '@/components/ui';

function reveal(rail: HTMLDivElement, { left, right }: Pick<DOMRect, 'left' | 'right'>) {
  const view = rail.getBoundingClientRect();
  // Yonganın başlangıcına hizala ki şeridin snap noktası yongayı tekrar kesmesin.
  if (left < view.left - 0.5 || right > view.right + 0.5) {
    rail.scrollTo?.({ left: rail.scrollLeft + left - view.left, behavior: 'instant' });
  }
}

function revealSelection(rail: HTMLDivElement) {
  const selected = rail.querySelectorAll<HTMLButtonElement>('button[aria-pressed="true"]');
  const first = selected[0]?.getBoundingClientRect();
  const last = selected[selected.length - 1]?.getBoundingClientRect();
  if (!first || !last) return;
  // Birlikte sığmayan seçimlerde şeridin ilerisindeki seçime öncelik ver.
  const left = last.right - first.left <= rail.clientWidth ? first.left : last.left;
  reveal(rail, { left, right: last.right });
}

export function MentorQuickFilterRail({
  children,
  scrollPositionRef,
}: {
  children: ReactNode;
  scrollPositionRef: RefObject<number>;
}) {
  const t = useTranslations('mentors.filters');
  const id = useId();
  const rail = useRef<HTMLDivElement>(null);
  const [direction, setDirection] = useState<'next' | 'previous' | null>('next');

  function update(element: HTMLDivElement) {
    const end = element.scrollWidth - element.clientWidth;
    setDirection(end <= 1 ? null : end - element.scrollLeft <= 1 ? 'previous' : 'next');
  }

  useLayoutEffect(() => {
    const element = rail.current;
    if (!element) return;
    element.scrollTo?.({ left: scrollPositionRef.current, behavior: 'instant' });
    revealSelection(element);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      const focused = element.querySelector<HTMLButtonElement>('button[aria-pressed]:focus');
      if (focused) reveal(element, focused.getBoundingClientRect());
      else revealSelection(element);
      update(element);
    });
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    return () => observer.disconnect();
  }, [scrollPositionRef]);

  return (
    <div className="flex min-w-0 flex-[1_1_100%] items-start gap-1 lg:flex-[2_1_38rem]">
      <div
        ref={rail}
        id={id}
        role="group"
        aria-label={t('quick')}
        onFocus={(event) => {
          const chip = event.target.closest('button[aria-pressed]');
          if (chip?.matches(':focus-visible')) {
            reveal(event.currentTarget, chip.getBoundingClientRect());
          }
        }}
        onScroll={(event) => {
          scrollPositionRef.current = event.currentTarget.scrollLeft;
          update(event.currentTarget);
        }}
        className="flex min-w-0 flex-1 flex-nowrap items-center gap-1.5 overflow-x-auto max-lg:[&>button]:snap-start max-lg:snap-x max-lg:snap-proximity max-lg:[scrollbar-width:none] max-lg:[&::-webkit-scrollbar]:hidden motion-safe:max-lg:scroll-smooth lg:gap-2 lg:pb-2"
      >
        {children}
      </div>
      <button
        type="button"
        tabIndex={-1}
        aria-controls={id}
        aria-label={t(direction === 'previous' ? 'quickPrevious' : 'quickNext')}
        disabled={direction === null}
        className={`press-control inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border-control bg-surface text-primary focus-visible:outline-2 focus-visible:outline-primary lg:hidden ${direction === null ? 'invisible' : ''}`}
        onClick={() => {
          const element = rail.current;
          if (element)
            element.scrollTo({ left: direction === 'previous' ? 0 : element.scrollWidth });
        }}
      >
        {direction === 'previous' ? <ChevronLeftIcon /> : <ChevronRightIcon />}
      </button>
    </div>
  );
}
