// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { renderUi } from '@/test/render';

import messages from '../../../messages/tr.json';
import { Tabs } from './tabs';

const items = [
  { id: 'a', label: 'Hakkında', content: <p>A içeriği</p> },
  { id: 'b', label: 'Deneyim', content: <p>B içeriği</p> },
  { id: 'c', label: 'Eğitim', content: <p>C içeriği</p> },
];

const moreItems = [...items, { id: 'd', label: 'Mentorlar', content: <p>D içeriği</p> }];

describe('Tabs', () => {
  it('liste adlandırılır; seçili sekme aria-selected ve panelle etiketlidir', () => {
    renderUi(<Tabs label="Profil bölümleri" items={items} />);

    expect(screen.getByRole('tablist', { name: 'Profil bölümleri' })).toBeInTheDocument();
    const selected = screen.getByRole('tab', { name: 'Hakkında' });
    expect(selected).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Hakkında' })).toHaveTextContent('A içeriği');
  });

  it('yalnız seçili sekme sekme sırasındadır (roving tabindex)', () => {
    renderUi(<Tabs label="Profil" items={items} />);

    expect(screen.getByRole('tab', { name: 'Hakkında' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Deneyim' })).toHaveAttribute('tabindex', '-1');
  });

  it('ok tuşları, Home ve End sekmeleri gezer, odağı ve seçimi taşır', async () => {
    const { user } = renderUi(<Tabs label="Profil" items={items} />);

    await user.tab();
    expect(screen.getByRole('tab', { name: 'Hakkında' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Deneyim' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Deneyim' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Deneyim' })).toHaveTextContent('B içeriği');

    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Eğitim' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Hakkında' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Eğitim' })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Hakkında' })).toHaveFocus();
  });

  it('dar şeritte üç sekmeye kadar sekmeler eşit genişler, daha fazlası kaydırma durakları kullanır', () => {
    const { rerender } = renderUi(<Tabs label="Profil" items={items} />);
    const list = screen.getByRole('tablist');
    expect(list).not.toHaveClass('snap-x');
    expect(screen.getByRole('tab', { name: 'Eğitim' })).toHaveClass('flex-1');

    rerender(<Tabs label="Profil" items={moreItems} />);
    expect(list).toHaveClass('snap-x', 'snap-mandatory');
    expect(screen.getByRole('tab', { name: 'Mentorlar' })).toHaveClass('snap-start');
  });

  it('sunucu çiziminde dar şerit oklarının yeri ayrılır, geniş şeritte satır gizlenir', () => {
    const serverMarkup = document.createElement('div');
    serverMarkup.innerHTML = renderToString(
      <NextIntlClientProvider locale="tr" messages={messages} timeZone="Europe/Istanbul">
        <Tabs label="Profil" items={moreItems} />
      </NextIntlClientProvider>,
    );
    const controls = serverMarkup.querySelector('[role="group"][aria-label="Profil"]');

    expect(controls).not.toBeNull();
    expect(controls?.querySelectorAll('button')).toHaveLength(2);
    expect(controls).toHaveClass('invisible', '@2xl:hidden');
    expect(controls).not.toHaveClass('hidden');
    expect(controls?.closest('[class~="@container"]')).toBeTruthy();
  });

  it('kaydırma ipucu şeridi ilerletir; klavyeyle seçim gizli sekmeyi odağıyla birlikte gösterir', async () => {
    const { user } = renderUi(<Tabs label="Profil" items={moreItems} />);
    const list = screen.getByRole('tablist');
    const selected = screen.getByRole('tab', { name: 'Hakkında' });
    const last = screen.getByRole('tab', { name: 'Mentorlar' });
    const scrollTo = vi.fn();
    Object.defineProperties(list, {
      scrollTo: { value: scrollTo },
      clientWidth: { value: 200 },
      scrollWidth: { value: 400 },
    });
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 120, 200, 44));
    vi.spyOn(last, 'getBoundingClientRect').mockReturnValue(new DOMRect(320, 120, 100, 44));

    fireEvent.scroll(list);
    expect(list.parentElement?.querySelector('[data-tabs-fade=end]')).toBeInTheDocument();
    const previous = screen.getByRole('button', { name: messages.ui.tabs.previous });
    const next = screen.getByRole('button', { name: messages.ui.tabs.next });
    expect(previous).toHaveAttribute('aria-disabled', 'true');
    expect(previous).toHaveAttribute('tabindex', '-1');
    expect(next).toHaveAttribute('tabindex', '-1');
    expect(next).toHaveAttribute('aria-controls', list.id);
    selected.focus();
    await user.tab();
    expect(screen.getByRole('tabpanel', { name: 'Hakkında' })).toHaveFocus();

    await user.click(next);
    expect(scrollTo).toHaveBeenCalledWith({ left: 200 });
    expect(selected).toHaveAttribute('aria-selected', 'true');

    scrollTo.mockClear();
    const focus = vi.spyOn(last, 'focus');
    selected.focus();
    await user.keyboard('{End}');
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(scrollTo).toHaveBeenCalledWith({ left: 200 });
    expect(last).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Mentorlar' })).toHaveTextContent('D içeriği');
  });

  it('dışarıdan değişen seçim soldaki sekmeyi görünür alana alır', () => {
    const { rerender } = renderUi(<Tabs label="Profil" items={items} value="c" />);
    const list = screen.getByRole('tablist');
    const first = screen.getByRole('tab', { name: 'Hakkında' });
    const scrollTo = vi.fn();
    Object.defineProperty(list, 'scrollTo', { value: scrollTo });
    list.scrollLeft = 180;
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 120, 200, 44));
    vi.spyOn(first, 'getBoundingClientRect').mockReturnValue(new DOMRect(-160, 120, 100, 44));

    rerender(<Tabs label="Profil" items={items} value="a" />);
    expect(scrollTo).toHaveBeenCalledWith({ left: 0 });
    expect(first).toHaveAttribute('aria-selected', 'true');
  });

  it('şerit daralınca seçili sekmeyi yeniden görünür alana alır', () => {
    let resize: ResizeObserverCallback | undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    try {
      renderUi(<Tabs label="Profil" items={items} defaultId="c" />);
      const list = screen.getByRole('tablist');
      const selected = screen.getByRole('tab', { name: 'Eğitim' });
      const scrollTo = vi.fn();
      Object.defineProperty(list, 'scrollTo', { value: scrollTo });
      vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 120, 210, 44));
      vi.spyOn(selected, 'getBoundingClientRect').mockReturnValue(new DOMRect(160, 120, 100, 44));

      act(() => resize?.([], {} as ResizeObserver));
      expect(scrollTo).toHaveBeenCalledWith({ left: 50 });
      expect(selected).toHaveAttribute('aria-selected', 'true');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('aynı sayıdaki sekmeler üst çizimde yenilenince gözatma konumu korunur', () => {
    const { rerender } = renderUi(<Tabs label="Profil" items={items} />);
    const list = screen.getByRole('tablist');
    const selected = screen.getByRole('tab', { name: 'Hakkında' });
    const scrollTo = vi.fn();
    Object.defineProperty(list, 'scrollTo', { value: scrollTo });
    list.scrollLeft = 180;
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 120, 200, 44));
    vi.spyOn(selected, 'getBoundingClientRect').mockReturnValue(new DOMRect(-160, 120, 100, 44));

    rerender(<Tabs label="Profil" items={items.map((item) => ({ ...item }))} />);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(list.scrollLeft).toBe(180);
  });
});
