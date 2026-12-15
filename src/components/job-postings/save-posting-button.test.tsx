// @vitest-environment jsdom
import { act, fireEvent, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderWithToasts } from '@/test/render';
import type { ActionResult } from '@/contracts/result';
import { SavePostingButton } from './save-posting-button';

const mocks = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn() }));
vi.mock('@/server/actions/job-postings', () => ({ setSavedJobPosting: mocks.save }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));

it('beklerken kaydedilmiş görünür, başarısızsa aynı yerde geri alınır ve yeniden denenebilir', async () => {
  const first = Promise.withResolvers<ActionResult<{ saved: boolean }>>();
  mocks.save
    .mockReturnValueOnce(first.promise)
    .mockResolvedValueOnce({ ok: true, data: { saved: true } });
  renderWithToasts(
    <SavePostingButton postingId="ilan-1" title="Veri stajı" initialSaved={false} />,
  );
  const button = screen.getByRole('button', { name: 'Veri stajı ilanını kaydet' });

  const control = within(button.parentElement!);
  fireEvent.click(button);
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(button).toHaveTextContent('Kaydedildi');
  expect(button).toHaveAttribute('aria-busy', 'true');
  fireEvent.click(button);
  expect(mocks.save).toHaveBeenCalledTimes(1);
  await act(async () => first.resolve({ ok: false, errorCode: 'RESOURCE_NOT_FOUND' }));
  expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(control.getByRole('alert')).toBeVisible();
  expect(mocks.refresh).not.toHaveBeenCalled();

  await act(async () => fireEvent.click(button));
  expect(mocks.save).toHaveBeenLastCalledWith({ postingId: 'ilan-1', saved: true });
  expect(button).toHaveAttribute('aria-pressed', 'true');
  expect(control.queryByRole('alert')).not.toBeInTheDocument();
  expect(mocks.refresh).toHaveBeenCalledTimes(1);
});
