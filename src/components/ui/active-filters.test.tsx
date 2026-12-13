// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderUi } from '@/test/render';

import { ActiveFilters } from './active-filters';
import { rescueFocus } from './focus-rescue';

describe('ActiveFilters', () => {
  // Önceki testin odak yoklayıcısı aynı jsdom belgesinde yaşar; kapatılmazsa sonraki testin odağını o kurtarır.
  beforeEach(() => rescueFocus(document.createElement('div'))?.());

  it('etiketin tamamı kaldırma denetimidir; yalnız dokunulanın işi çalışır, temizle ayrı çalışır', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const clear = vi.fn();
    const { user } = renderUi(
      <ActiveFilters
        items={[
          { key: 'a', label: 'Staj', onRemove: first },
          { key: 'b', label: 'Konum: İstanbul', onRemove: second },
        ]}
        clear={{ onClear: clear }}
      />,
    );
    await user.click(screen.getByText('Konum: İstanbul'));
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(clear).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Filtreleri temizle' }));
    expect(clear).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Staj filtresini kaldır' })).toBeInTheDocument();
  });

  it('adres verilirse etiket ve temizle bağlantıdır (hidratasyondan önce de çalışır)', () => {
    renderUi(
      <ActiveFilters
        items={[{ key: 'a', label: 'Staj', href: '/ilanlar?tur=kisisel' }]}
        clear={{ href: '/ilanlar' }}
      />,
    );
    expect(screen.getByRole('link', { name: 'Staj filtresini kaldır' })).toHaveAttribute(
      'href',
      '/ilanlar?tur=kisisel',
    );
    expect(screen.getByRole('link', { name: 'Filtreleri temizle' })).toHaveAttribute(
      'href',
      '/ilanlar',
    );
  });

  it('klavyeyle kaldırılan etiket sayfadan kalkınca odak BODY’ye düşmez, başlığa gider', async () => {
    function Screen() {
      const [on, setOn] = useState(true);
      return (
        <main>
          <h1>Liste</h1>
          <ActiveFilters
            items={on ? [{ key: 'a', label: 'Staj', onRemove: () => setOn(false) }] : []}
            clear={{ onClear: () => setOn(false) }}
          />
        </main>
      );
    }
    const { user } = renderUi(<Screen />);
    screen.getByRole('button', { name: 'Staj filtresini kaldır' }).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Liste' })).toHaveFocus());
  });
});
