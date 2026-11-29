import { expect, it, vi } from 'vitest';

const redirect = vi.hoisted(() =>
  vi.fn(() => {
    throw new Error('redirect');
  }),
);
vi.mock('next/navigation', () => ({ permanentRedirect: redirect }));
import MentorFaqPage from './page';

it('eski mentor SSS adresini kalıcı olarak Havuz’a yönlendirir', () => {
  expect(() => MentorFaqPage()).toThrow('redirect');
  expect(redirect).toHaveBeenCalledWith('/havuz');
});
