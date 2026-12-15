import { expect, it, vi } from 'vitest';
const actions = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/server/actions/job-postings', () => ({
  getJobPosting: actions.get,
  previewJobPostingContact: async () => ({
    ok: true,
    data: { canRequest: false, postingTitle: null, organizationName: null, requestableFields: [] },
  }),
}));
import DetailPage from './page';
it('sunucu, geçiş servisinden gelen yazar kimliğini istemci bileşenine geçirmez', async () => {
  actions.get.mockResolvedValue({
    ok: true,
    data: {
      id: 'ilan',
      kind: 'INTERNSHIP',
      title: 'Staj',
      organizationName: 'Kurum',
      companyId: null,
      location: 'İstanbul',
      isRemote: false,
      deadlineOn: '2027-01-01',
      daysLeft: 2,
      applyMethod: 'CONTACT_REQUEST',
      publishedAt: new Date(),
      authorKind: 'ALUMNI',
      sourceHost: null,
      targetDepartments: [],
      matchTags: [{ slug: 'software', label: null }],
      description: 'Örnek',
      applyUrl: null,
      contactUserId: 'gizli-yazar',
    },
  });
  const result = await DetailPage({ params: Promise.resolve({ id: 'ilan' }) });
  expect(JSON.stringify(result.props)).not.toContain('gizli-yazar');
  expect(result.props.posting.id).toBe('ilan');
  expect(result.props.posting.matchTags).toEqual([{ slug: 'software', label: null }]);
});

it('dönüş bilgisi sekmeyi, geçerli süzgeçleri ve sayfayı taşır', async () => {
  const result = await DetailPage({
    params: Promise.resolve({ id: 'ilan' }),
    searchParams: Promise.resolve({
      tur: 'disaridan',
      kind: 'INTERNSHIP',
      q: 'İstanbul stajı',
      page: '3',
      donus: '//ornek.invalid',
      departmentId: ['bir', 'iki'],
    }),
  });
  expect(result.props.listQuery).toBe(
    '?q=%C4%B0stanbul+staj%C4%B1&kind=INTERNSHIP&tur=disaridan&page=3',
  );
});
