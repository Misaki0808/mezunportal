import { useTranslations } from 'next-intl';
import { type ReactNode, type RefObject, useId, useLayoutEffect, useRef, useState } from 'react';

import { ChevronLeftIcon, ChevronRightIcon } from '@/components/ui';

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
    if (!element || typeof ResizeObserver === 'undefined') return;
    element.scrollTo({ left: scrollPositionRef.current, behavior: 'instant' });
    const observer = new ResizeObserver(() => update(element));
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
