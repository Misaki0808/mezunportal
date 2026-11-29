// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import { renderUi } from '@/test/render';
import { MessageReports, type MessageReportActions } from './message-reports';
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});
it('yalnız verilen şikâyet kopyasını gösterir; karar gerekçesi ve onayı olmadan işlem yapmaz', async () => {
  const actions: MessageReportActions = {
    list: vi.fn(),
    resolve: vi
      .fn()
      .mockResolvedValue({ ok: true, data: { reportId: 'report', status: 'RESOLVED' } }),
  };
  renderUi(
    <MessageReports
      initial={{
        items: [
          {
            id: 'report',
            createdAt: '2030-06-17T10:00:00Z',
            reason: 'Uygunsuz içerik',
            snapshot: 'Yalnız raporlanan sentetik mesaj',
            senderId: 'sender',
            senderName: 'Örnek Gönderen',
            messageDeleted: false,
            openAboutSender: 1,
          },
        ],
        nextCursor: null,
      }}
      actions={actions}
    />,
  );
  expect(screen.getByText('Yalnız raporlanan sentetik mesaj')).toBeVisible();
  expect(screen.queryByRole('link', { name: /Sohbet/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Mesajı kaldır' }));
  const confirm = screen.getByRole('button', { name: 'Onayla' });
  fireEvent.click(confirm);
  expect(actions.resolve).not.toHaveBeenCalled();
  const input = screen.getByRole('textbox', { name: /Gerekçe/ });
  expect(input).toBeInvalid();
  expect(input).toHaveFocus();
  fireEvent.change(input, { target: { value: 'Kurallara aykırı' } });
  await act(async () => fireEvent.click(confirm));
  expect(actions.resolve).toHaveBeenCalledWith({
    reportId: 'report',
    decision: 'REMOVE',
    reason: 'Kurallara aykırı',
  });
  expect(screen.queryByText('Yalnız raporlanan sentetik mesaj')).toBeNull();
});
