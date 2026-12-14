'use client';

import { useHydrated } from '@/hooks/use-hydrated';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

import { cn } from './cn';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';

export type TabItem = { id: string; label: string; content: ReactNode };

export type TabsProps = {
  items: readonly TabItem[];
  /** Sekme listesinin erişilebilir adı (ZORUNLU). */
  label: string;
  defaultId?: string;
  value?: string;
  onValueChange?: (id: string) => void;
  className?: string;
};

/**
 * WAI-ARIA sekmeler: ok tuşları (←/→, Home/End) sekmeler arasında gezinir ve seçer; yalnız seçili
 * sekme sekme sırasındadır (roving tabindex), içerik paneli sekmeyle etiketlidir.
 */
export function Tabs({ items, label, defaultId, value, onValueChange, className }: TabsProps) {
  const t = useTranslations('ui.tabs');
  const baseId = useId();
  const listId = `${baseId}-tabs`;
  const itemCount = items.length;
  const compact = itemCount <= 3;
  const [internal, setInternal] = useState(defaultId ?? items[0]?.id);
  const hydrated = useHydrated();
  const selectedId = value ?? internal;
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const listRef = useRef<HTMLDivElement>(null);
  const reveal = useCallback((id: string | undefined) => {
    const tab = id === undefined ? undefined : tabRefs.current.get(id);
    const list = listRef.current;
    if (!tab || !list) return;
    // Yalnız şeridi kaydır. Odağı alırken sayfanın dikey konumunu koru.
    const item = tab.getBoundingClientRect();
    const view = list.getBoundingClientRect();
    if (item.left < view.left - 1) {
      list.scrollTo?.({ left: list.scrollLeft + item.left - view.left });
    } else if (item.right > view.right + 1) {
      list.scrollTo?.({ left: list.scrollLeft + item.right - view.right });
    }
  }, []);
  // Şerit sığmayınca kaydırma ipucu: hangi kenarda gizli sekme var?
  const [edges, setEdges] = useState({ start: false, end: false });
  const measure = useCallback(() => {
    const list = listRef.current;
    if (!list) return;
    const start = list.scrollLeft > 1;
    const end = list.scrollLeft + list.clientWidth < list.scrollWidth - 1;
    setEdges((old) => (old.start === start && old.end === end ? old : { start, end }));
  }, []);
  useEffect(() => {
    function sync() {
      reveal(selectedId);
      measure();
    }

    sync();
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(sync);
    observer.observe(list);
    for (const tab of tabRefs.current.values()) observer.observe(tab);
    return () => observer.disconnect();
  }, [measure, itemCount, reveal, selectedId]);

  function select(id: string) {
    if (value === undefined) setInternal(id);
    onValueChange?.(id);
    tabRefs.current.get(id)?.focus({ preventScroll: true });
    reveal(id);
  }

  function browse(direction: -1 | 1) {
    const list = listRef.current;
    if (!list) return;
    list.scrollTo({ left: list.scrollLeft + direction * list.clientWidth });
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = items.findIndex((item) => tabRefs.current.get(item.id) === event.target);
    if (index < 0) return;
    let next = -1;
    if (event.key === 'ArrowRight') next = (index + 1) % items.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + items.length) % items.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = items.length - 1;
    else return;
    event.preventDefault();
    const target = items[next];
    if (target) select(target.id);
  }

  const hasOverflow = edges.start || edges.end;
  const browseButton =
    'press-control flex size-11 items-center justify-center rounded-control text-primary hover:bg-primary-soft hover:text-on-primary-soft aria-disabled:text-fg-subtle';

  return (
    <div
      data-tabs-root=""
      data-hydrated={hydrated ? 'true' : undefined}
      className={cn('min-w-0', className)}
    >
      <div className="@container">
        <div className="relative">
          <div
            ref={listRef}
            id={listId}
            role="tablist"
            aria-label={label}
            onKeyDown={onKeyDown}
            onScroll={measure}
            className={cn(
              'flex min-w-0 gap-2 overflow-x-auto border-b border-border',
              !compact && 'snap-x snap-mandatory @2xl:snap-none',
            )}
          >
            {items.map((item) => {
              const selected = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    if (node) tabRefs.current.set(item.id, node);
                    else tabRefs.current.delete(item.id);
                  }}
                  type="button"
                  role="tab"
                  id={`${baseId}-tab-${item.id}`}
                  aria-selected={selected}
                  aria-controls={`${baseId}-panel-${item.id}`}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => select(item.id)}
                  className={cn(
                    'press-control -mb-px min-h-11 min-w-0 max-w-full border-b-2 px-2 py-1 text-sm font-medium [overflow-wrap:anywhere] focus-visible:-outline-offset-2 @2xl:flex-none @2xl:px-4 @2xl:text-base',
                    compact ? 'flex-1' : 'snap-start shrink-0 basis-[calc((100%_-_1rem)/3)]',
                    selected
                      ? 'border-primary text-primary'
                      : 'border-transparent text-fg-muted hover:text-fg',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          {edges.start && (
            <span
              aria-hidden="true"
              data-tabs-fade="start"
              className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-[linear-gradient(to_right,var(--color-bg),transparent)]"
            />
          )}
          {edges.end && (
            <span
              aria-hidden="true"
              data-tabs-fade="end"
              className="pointer-events-none absolute inset-y-0 right-0 w-2 bg-[linear-gradient(to_left,var(--color-bg),transparent)]"
            />
          )}
        </div>
        {/* Dar şeritte düğmeler ölçülürken panelin yeri sabit kalır. */}
        {(!compact || hasOverflow) && (
          <div
            className={cn('mt-1 flex justify-end gap-2', !hasOverflow && 'invisible @2xl:hidden')}
            role="group"
            aria-label={label}
          >
            <button
              type="button"
              data-tabs-scroll="start"
              aria-label={t('previous')}
              aria-controls={listId}
              tabIndex={-1}
              aria-disabled={!edges.start}
              onClick={() => {
                if (edges.start) browse(-1);
              }}
              className={browseButton}
            >
              <ChevronLeftIcon aria-hidden="true" />
            </button>
            <button
              type="button"
              data-tabs-scroll="end"
              aria-label={t('next')}
              aria-controls={listId}
              tabIndex={-1}
              aria-disabled={!edges.end}
              onClick={() => {
                if (edges.end) browse(1);
              }}
              className={browseButton}
            >
              <ChevronRightIcon aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {items.map((item) => (
        <div
          key={item.id}
          role="tabpanel"
          id={`${baseId}-panel-${item.id}`}
          aria-labelledby={`${baseId}-tab-${item.id}`}
          hidden={item.id !== selectedId}
          tabIndex={0}
          className="pt-4"
        >
          {item.id === selectedId ? item.content : null}
        </div>
      ))}
    </div>
  );
}
