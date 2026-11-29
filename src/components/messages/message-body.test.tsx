// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { renderUi } from '@/test/render';
import { MessageBody } from './message-body';

it('yalnız güvenli https tıklanır, metin ve HTML girdisi aynen metin kalır', () => {
  const text =
    '<img src=x onerror=alert(1)> https://example.org/yol?q=1\nhttp://example.org javascript:alert(1) https://user:pass@example.org/';
  const { container } = renderUi(<MessageBody text={text} />);
  expect(container.textContent).toBe(text);
  expect(container.querySelector('img')).toBeNull();
  const links = container.querySelectorAll('a');
  expect(links).toHaveLength(1);
  expect(links[0]).toHaveAttribute('href', 'https://example.org/yol?q=1');
  expect(links[0]).toHaveAttribute('target', '_blank');
  expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer nofollow');
});
