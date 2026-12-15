import { PrismaPg } from '@prisma/adapter-pg';
import messages from '../../messages/tr.json' with { type: 'json' };
import { CURRENT_CONSENT_VERSIONS, REQUIRED_CONSENT_DOCUMENTS } from '../../src/contracts/privacy';
import { PrismaClient } from '../../src/generated/prisma/client';
import { expect, test } from './fixture';
import { waitForHydratedForm } from './hydration';
import { signInAs } from './login';

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());

test('taslak-1 onaylarıyla girişte zorunlu metinler yenilenir, aktarım tercihi isteğe bağlı kalır', async ({
  page,
}) => {
  test.setTimeout(75_000);
  const { id: userId } = await db.user.findUniqueOrThrow({
    where: { email: 'student@test.mezunportal.local' },
    select: { id: true },
  });
  const transfer = 'CROSS_BORDER_TRANSFER';
  const documents = [...REQUIRED_CONSENT_DOCUMENTS, transfer];
  const lastDecisions = () =>
    Promise.all(
      documents.map((documentType) =>
        db.consent.findFirstOrThrow({
          where: { userId, documentType },
          orderBy: [{ createdAt: 'desc' }, { granted: 'asc' }, { id: 'desc' }],
          select: { version: true, granted: true },
        }),
      ),
    );
  // Her motor aynı tohum hesabını, kendi tarayıcı oturumunda eski onaylarla açar.
  await db.consent.createMany({
    data: documents.map((documentType) => ({
      userId,
      documentType,
      version: 'taslak-1',
      granted: true,
    })),
  });
  const t = messages.privacyScreens.consent;
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAs(page, 'student', '/hesap');
  await expect(page).toHaveURL(/\/onay\?donus=%2Fhesap$/);
  await expect(page.getByRole('heading', { name: t.renewTitle })).toBeVisible();

  const readNotice = page.getByRole('checkbox', { name: t.noticeRead, exact: true });
  const acceptTerms = page.getByRole('checkbox', { name: t.accept, exact: true });
  const allowTransfer = page.getByRole('checkbox', { name: t.optionalAccept, exact: true });
  await expect(readNotice).not.toBeChecked();
  await expect(acceptTerms).not.toBeChecked();
  await expect(allowTransfer).not.toBeChecked();
  await expect(lastDecisions()).resolves.toEqual(
    documents.map(() => ({ version: 'taslak-1', granted: true })),
  );
  await waitForHydratedForm(page, t.submit);
  await readNotice.check();
  await acceptTerms.check();
  await page.getByRole('button', { name: t.submit, exact: true }).click();
  await expect(page).toHaveURL(/\/hesap$/);
  await expect(lastDecisions()).resolves.toEqual(
    documents.map((documentType) => ({
      version: CURRENT_CONSENT_VERSIONS[documentType],
      granted: documentType !== transfer,
    })),
  );
});
