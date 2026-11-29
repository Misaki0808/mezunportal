// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { renderUi } from '@/test/render';
import { MessageLink } from './message-link';

it('kişi adı erişilebilir adda, hedef yalnız kodlanmış kime parametresinde', () => {
  renderUi(<MessageLink userId="id?x=1&y=2" name="Örnek Kişi" />);
  expect(screen.getByRole('link', { name: /Örnek Kişi/ })).toHaveAttribute(
    'href',
    '/mesajlar/yeni?kime=id%3Fx%3D1%26y%3D2',
  );
});
