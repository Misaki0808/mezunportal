import { afterAll, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { jsx } from 'react/jsx-runtime';
import { NextIntlClientProvider } from 'next-intl';
import { CompanyContactRequests } from '@/components/company/contact-requests';
import { ToastProvider } from '@/components/ui';
import { createTestPrisma } from '@/test/db';
import {
  addGrant,
  addMembership,
  createInstitution,
  createUser,
  grantRequiredConsents,
} from '@/test/fixtures';
import messages from '../../../messages/tr.json';
import { applyForCompany, decideCompanyApplication } from './company-account';
import { listContactRequests } from './contactRequest';
import { buildDataExport } from './dataExport';
import { deleteAccount } from './accountDeletion';

vi.mock('@/server/actions/company-contact', () => ({
  listCompanyContactRequests: vi.fn(),
  withdrawCompanyContact: vi.fn(),
}));

const db = createTestPrisma();
afterAll(() => db.$disconnect());

it('aday silinince bekleyen ve kapanmış firma taleplerinde kişisel başlık temizlenir', async () => {
  const { deptA1 } = await createInstitution(db);
  const firmUser = await createUser(db, { email: `${crypto.randomUUID()}@sirket.example` });
  const admin = await createUser(db);
  await addMembership(db, { userId: admin, departmentId: deptA1, role: 'ACADEMIC' });
  await addGrant(db, { userId: admin, scope: 'DEPARTMENT', departmentId: deptA1 });
  await grantRequiredConsents(db, admin);
  await grantRequiredConsents(db, firmUser);
  const firm = await applyForCompany(db, firmUser, {
    departmentId: deptA1,
    companyName: `Firma ${crypto.randomUUID()}`,
    contactTitle: 'Yetkili',
  });
  await decideCompanyApplication(db, admin, {
    id: firm.id,
    decision: 'APPROVE',
    reason: 'Başvuru doğrulandı',
  });
  const ownerEmail = `${crypto.randomUUID()}@example.invalid`;
  const owner = await createUser(db, { email: ownerEmail });
  await addMembership(db, { userId: owner, departmentId: deptA1, role: 'STUDENT' });
  const department = await db.department.findUniqueOrThrow({ where: { id: deptA1 } });
  const headline = 'Adayın önceki kişisel başlığı';
  const retainedMessage = 'Gönderenin kendi notu';
  const common = {
    requesterId: firmUser,
    requesterCompanyId: firm.id,
    targetId: owner,
    source: 'SEEKER_PROFILE' as const,
    sourceTitle: headline,
    sourceOrganization: department.name,
    fields: ['EMAIL' as const],
    message: retainedMessage,
  };
  const pending = await db.contactRequest.create({ data: common });
  const closed = await db.contactRequest.create({
    data: { ...common, status: 'REJECTED', decidedAt: new Date() },
  });

  await deleteAccount(
    db,
    owner,
    { confirmEmail: ownerEmail, publishedContent: 'DELETE' },
    { removeStoredFiles: null },
  );
  expect(
    await db.contactRequest.findMany({ where: { id: { in: [pending.id, closed.id] } } }),
  ).toEqual(
    expect.arrayContaining(
      [pending, closed].map(({ id, createdAt }) =>
        expect.objectContaining({
          id,
          createdAt,
          status: 'REJECTED',
          sourceTitle: 'Silinmiş aday',
          sourceOrganization: department.name,
          message: retainedMessage,
        }),
      ),
    ),
  );

  // Önceki sürümde silinmiş hesaba ait yerleşik kayıt da okunurken temizlenir.
  const legacy = await db.contactRequest.create({
    data: { ...common, status: 'REJECTED', decidedAt: new Date() },
  });
  const page = await listContactRequests(db, firmUser, { box: 'OUTGOING', limit: 20 });
  const html = renderToStaticMarkup(
    jsx(NextIntlClientProvider, {
      locale: 'tr',
      timeZone: 'Europe/Istanbul',
      messages,
      children: jsx(ToastProvider, {
        children: jsx(CompanyContactRequests, { initial: page }),
      }),
    }),
  );
  expect(html.match(/Silinmiş aday/g)).toHaveLength(3);
  expect(html).not.toContain(headline);
  const { contactRequests } = await buildDataExport(db, firmUser);
  for (const row of [pending, closed, legacy]) {
    expect(contactRequests.sent.find(({ id }) => id === row.id)).toMatchObject({
      status: 'REJECTED',
      createdAt: row.createdAt.toISOString(),
      origin: { title: 'Silinmiş aday', organization: department.name },
    });
  }
  expect(JSON.stringify(contactRequests)).not.toContain(headline);
});
