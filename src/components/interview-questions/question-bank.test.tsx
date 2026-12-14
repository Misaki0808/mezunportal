// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { renderUi } from '@/test/render';
import { CompanyQuestionCards, QuestionBank } from './question-bank';

const search = vi.hoisted(() => vi.fn());
vi.mock('@/server/actions/interview-questions', () => ({ getInterviewQuestions: search }));

it('güvenli şirket toplamını gösterir, sayfalarken arama ve sektörü korur', () => {
  renderUi(
    <QuestionBank
      filters={{ companyId: '', sectorId: 'sektor', q: 'veri analizi' }}
      data={{
        companies: [],
        sectors: [],
        total: 11,
        page: 1,
        pageSize: 10,
        groups: [
          {
            companyId: 'a',
            companyName: 'Örnek',
            companySlug: 'ornek',
            sector: null,
            questions: [
              { text: 'SQL örneği hazırla.', category: 'QUESTION' },
              { text: 'SQL örneği hazırla.', category: 'QUESTION' },
            ],
          },
        ],
      }}
    />,
  );
  expect(screen.getByText('11 şirketten tüyo bulundu.')).toBeVisible();
  expect(screen.getAllByText('SQL örneği hazırla.')).toHaveLength(2);
  expect(screen.queryByText(/deneyimde geçti/)).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Sonraki' })).toHaveAttribute(
    'href',
    '/mulakat-tuyolari?sectorId=sektor&q=veri+analizi&page=2',
  );
});

it('kayıt yokken sıfır sayaç yazmaz; anonim katkı çağrısını gösterir', () => {
  renderUi(
    <QuestionBank
      filters={{ companyId: '', sectorId: '', q: '' }}
      data={{
        companies: [],
        sectors: [],
        total: 0,
        page: 1,
        pageSize: 10,
        groups: [],
      }}
    />,
  );
  expect(screen.queryByText(/şirketten tüyo bulundu/)).not.toBeInTheDocument();
  expect(screen.getByText('Henüz gösterilebilecek tüyo yok.')).toBeVisible();
  expect(screen.getByText(/anonim tüyo verebilirsin/)).toBeVisible();
  expect(screen.getByRole('link', { name: 'Deneyim paylaş' })).toHaveAttribute(
    'href',
    '/deneyim/yeni',
  );
});

const bank = (over: Partial<Parameters<typeof QuestionBank>[0]['data']> = {}) => ({
  companies: [],
  sectors: [],
  total: 0,
  page: 1,
  pageSize: 10,
  groups: [],
  ...over,
});

it('süzgeçle eşleşme yokken "henüz yok"/gizlilik değil arama dili: tek eylem süzgeci temizlemek', () => {
  renderUi(<QuestionBank filters={{ companyId: '', sectorId: '', q: 'xyz' }} data={bank()} />);
  expect(screen.getByText('Bu seçimle eşleşen tüyo yok')).toBeVisible();
  expect(screen.queryByText('Henüz gösterilebilecek tüyo yok.')).not.toBeInTheDocument();
  expect(screen.queryByText(/en az üç farklı kişinin/)).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Filtreleri temizle' })).toHaveAttribute(
    'href',
    '/mulakat-tuyolari',
  );
  expect(screen.queryByRole('link', { name: 'Deneyim paylaş' })).not.toBeInTheDocument();
});

it('aralık dışı sayfada toplam sayı ile "henüz yok" çelişmez: bu sayfa boş, ilk sayfaya dön', () => {
  renderUi(
    <QuestionBank
      filters={{ companyId: '', sectorId: 'sektor', q: 'veri' }}
      data={bank({ total: 12, page: 5 })}
    />,
  );
  expect(screen.getByText('12 şirketten tüyo bulundu.')).toBeVisible();
  expect(screen.getByText('Bu sayfada tüyo yok')).toBeVisible();
  expect(screen.queryByText('Henüz gösterilebilecek tüyo yok.')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'İlk sayfaya dön' })).toHaveAttribute(
    'href',
    '/mulakat-tuyolari?sectorId=sektor&q=veri&page=1',
  );
});

it('ortak başlık (kart 424): tek h1; süzgeç formu GET ile aynı adrese gider ve eski ortalanmış kapsayıcı yok', () => {
  const { container } = renderUi(
    <QuestionBank
      filters={{ companyId: '', sectorId: '', q: '', page: 1 }}
      data={{
        companies: [{ id: 'c1', name: 'Örnek Yazılım A.Ş.' }],
        sectors: [{ id: 's1', name: 'Bilişim ve Yazılım' }],
        groups: [],
        total: 0,
        page: 1,
        pageSize: 10,
      }}
    />,
  );
  expect(screen.getByRole('heading', { level: 1, name: 'Mülakat tüyoları' })).toBeVisible();
  const form = container.querySelector('form[action="/mulakat-tuyolari"]') as HTMLElement;
  expect(form).not.toBeNull();
  expect(within(form).getByLabelText('Şirket')).toHaveAttribute('name', 'companyId');
  expect(within(form).getByRole('button', { name: 'Tüyoları göster' })).toBeVisible();
  expect(container.querySelector('.mx-auto')).toBeNull();
});

it('şirket sekmesi açıldığında şirketin anonim tüyolarını getirir', async () => {
  search.mockResolvedValueOnce({
    ok: true,
    data: bank({
      groups: [
        {
          companyId: 'a',
          companyName: 'Örnek',
          companySlug: 'ornek',
          sector: null,
          questions: [{ text: 'Önce varsayımını söyle.', category: 'QUESTION' }],
        },
      ],
    }),
  });
  renderUi(<CompanyQuestionCards companyId="a" />);
  expect(await screen.findByText('Önce varsayımını söyle.')).toBeVisible();
  expect(search).toHaveBeenCalledWith({ companyId: 'a' });
});

it('şirket sekmesi klavyeyle yeniden denenince odağı sekme panelinde tutar', async () => {
  search
    .mockRejectedValueOnce(new Error('network failure'))
    .mockResolvedValueOnce({ ok: true, data: bank() });
  const { user } = renderUi(
    <div role="tabpanel" aria-label="Mülakat tüyoları" tabIndex={0}>
      <CompanyQuestionCards companyId="a" />
    </div>,
  );
  const retry = await screen.findByRole('button', { name: 'Tekrar dene' });
  retry.focus();
  await user.keyboard('{Enter}');
  expect(await screen.findByText('Henüz gösterilebilecek tüyo yok.')).toBeVisible();
  expect(search).toHaveBeenLastCalledWith({ companyId: 'a' });
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole('tabpanel', { name: 'Mülakat tüyoları' })).toHaveFocus(),
  );
});
