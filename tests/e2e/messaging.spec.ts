import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client';
import { seedUserId } from '../../prisma/seed-accounts';
import messages from '../../messages/tr.json' with { type: 'json' };
import { expect, test, type Page } from './fixture';
import { loginAs } from './login';
import { waitForFormReady, waitForHydratedForm } from './hydration';

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});
test.afterAll(() => db.$disconnect());
// Her koşunun tek kullanımlık E2E DB'si vardır; iki akademik rolde randevu yan etkisi yoktur.
const aId = seedUserId('academic'),
  bId = seedUserId('departmentAdmin');
const key = [aId, bId].sort().join(':');
const thread = (page: Page) =>
  page.getByRole('region').filter({ has: page.getByRole('log', { name: 'Mesajlar' }) });
const bubble = (page: Page, text: string) =>
  thread(page).getByText(text, { exact: true }).locator('xpath=ancestor::div[2]');
async function cleanup() {
  const rows = await db.conversation.findMany({ where: { pairKey: key }, select: { id: true } });
  await db.inAppNotification.deleteMany({
    where: { kind: 'messageRequest', refId: { in: rows.map((r) => r.id) } },
  });
  await db.conversation.deleteMany({ where: { pairKey: key } });
  await db.messageBlock.deleteMany({
    where: {
      OR: [
        { blockerId: aId, blockedId: bId },
        { blockerId: bId, blockedId: aId },
      ],
    },
  });
  await db.rateLimit.deleteMany({
    where: {
      key: {
        in: [aId, bId].flatMap((id) =>
          ['message-send', 'message-request', 'message-report', 'message-recipient-search'].map(
            (kind) => `app:${kind}:${id}`,
          ),
        ),
      },
    },
  });
  await db.user.updateMany({
    where: { id: { in: [aId, bId] } },
    data: { messageRequestsOpen: true },
  });
}
test.beforeEach(cleanup);
test.afterEach(cleanup);
async function screenshot(page: Page, name: string) {
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (process.env.MESSAGING_EVIDENCE_DIR) {
      mkdirSync(process.env.MESSAGING_EVIDENCE_DIR, { recursive: true });
      await page.screenshot({
        path: join(process.env.MESSAGING_EVIDENCE_DIR, `${name}-${width}.png`),
        fullPage: true,
      });
    }
  }
}
async function evidence(page: Page, name: string, project: string) {
  const evidenceDir = process.env.MESSAGE_PICKER_EVIDENCE_DIR;
  if (!evidenceDir) return;
  const original = page.viewportSize()!;
  const folder = join(evidenceDir, project);
  mkdirSync(folder, { recursive: true });
  try {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 720 : 900 });
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        await page.screenshot({ path: join(folder, `${name}-${width}-${colorScheme}.png`) });
      }
    }
  } finally {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.setViewportSize(original);
  }
}

test('663 · artıdan kişi seçimi, istek ve dört saniye içinde mesaj', async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 390, height: 720 });
  const peerContext = await browser.newContext({ baseURL, viewport: { width: 390, height: 720 } });
  try {
    const peer = await peerContext.newPage();
    await loginAs(page, 'academic');
    await loginAs(peer, 'departmentAdmin');
    await db.mentorProfile.upsert({
      where: { userId: bId },
      create: {
        userId: bId,
        isActive: true,
        monthlyCapacity: 4,
        sessionMinutes: 20,
        meetingModes: ['ONLINE'],
      },
      update: { isActive: true },
    });
    const { name } = await db.user.findUniqueOrThrow({
      where: { id: bId },
      select: { name: true },
    });
    await Promise.all([page.goto('/mesajlar'), peer.goto('/mesajlar')]);
    await expect(page.getByRole('heading', { name: 'Henüz mesajın yok' })).toBeVisible();
    const inbox = await peer.request.get('/api/mesajlar');
    expect(inbox.status()).toBe(200);
    const empty = await peer.request.get('/api/mesajlar', {
      headers: { 'If-None-Match': inbox.headers().etag! },
    });
    expect(empty.status()).toBe(304);
    expect(await empty.text()).toBe('');
    const plus = page
      .locator('header')
      .filter({ has: page.getByRole('heading', { name: 'Mesajlar', exact: true }) })
      .getByRole('link', { name: 'Yeni mesaj', exact: true });
    await expect(plus).toBeInViewport({ ratio: 1 });
    expect((await plus.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await evidence(page, '01-mesajlar-bos', info.project.name);
    await plus.click();
    const search = page.getByRole('searchbox', { name: 'Kime yazmak istiyorsun?' });
    await waitForFormReady(search);
    await search.fill(name);
    const recipient = page.getByRole('link', { name, exact: true });
    await expect(recipient).toHaveAttribute('href', `/mesajlar/yeni?kime=${bId}`);
    await evidence(page, '02-kisi-sec', info.project.name);
    await recipient.click();
    await expect(page.getByText(/İlk mesajın istek olarak gider/)).toBeVisible();
    await waitForHydratedForm(page, 'İsteği gönder');
    await page.getByRole('button', { name: 'İsteği gönder', exact: true }).click();
    const requestBody = page.getByRole('textbox', { name: /Mesajın/ });
    await expect(requestBody).toBeFocused();
    await expect(requestBody).toHaveAttribute('aria-invalid', 'true');
    await requestBody.fill('Bir şey danışabilir miyim?');
    await page.getByRole('button', { name: 'İsteği gönder', exact: true }).click();
    await expect(page).toHaveURL(/\/mesajlar\/[^/?]+$/, { timeout: 20_000 });
    const conversation = await db.conversation.findUniqueOrThrow({ where: { pairKey: key } });
    await expect(thread(page).getByText('İsteğin gönderildi', { exact: true })).toBeVisible();

    // The inbox was opened before the request and receives it without a navigation or reload.
    await expect(peer.getByText('Bir şey danışabilir miyim?', { exact: true })).toBeVisible({
      timeout: 8_000,
    });
    await evidence(peer, '03-mesajlar-dolu', info.project.name);
    await peer.getByRole('button', { name: 'Kabul et', exact: true }).click();
    await expect(peer).toHaveURL(new RegExp(`/mesajlar/${conversation.id}$`));
    expect(
      (
        await db.inAppNotification.findUniqueOrThrow({
          where: { key: `messageRequest:${conversation.id}:${bId}` },
        })
      ).readAt,
    ).not.toBeNull();
    const composer = thread(page).getByRole('textbox', { name: 'Mesajın' });
    await expect(composer).toBeVisible({ timeout: 8_000 });
    await Promise.all([
      waitForFormReady(composer),
      waitForFormReady(thread(peer).getByRole('textbox', { name: 'Mesajın' })),
    ]);

    const message = 'Bu hafta özgeçmişimi inceler misin?';
    await composer.fill(message);
    const send = thread(page).getByRole('button', { name: 'Gönder', exact: true });
    await send.evaluate((button) =>
      button.addEventListener(
        'click',
        () => {
          document.documentElement.dataset.testSentAt = String(Date.now());
        },
        { once: true, capture: true },
      ),
    );
    // Measure the actual click event to DOM insertion, excluding the driver's actionability waits.
    const arrival = peer.waitForFunction(
      (text) =>
        Array.from(document.querySelectorAll('[role="log"] p')).some(
          (node) => node.textContent === text,
        )
          ? Date.now()
          : false,
      message,
      { timeout: 8_000 },
    );
    const unreadRefresh = peer.waitForResponse(
      (response) => response.url().endsWith('/api/mesajlar/okunmamis') && response.ok(),
      { timeout: 8_000 },
    );
    await send.click();
    const sentAt = await page.evaluate(() => Number(document.documentElement.dataset.testSentAt));
    const elapsed = (await (await arrival).jsonValue()) - sentAt;
    await info.attach('663-poll-ms', { body: String(elapsed), contentType: 'text/plain' });
    expect(sentAt).toBeGreaterThan(0);
    expect(elapsed).toBeLessThanOrEqual(4_000);
    await expect(thread(peer).getByText(message, { exact: true })).toBeInViewport();
    expect(await (await unreadRefresh).json()).toEqual({ unread: 0 });

    await composer.fill('Bir de staj başvurusu hakkında sorum var.');
    await thread(page).getByRole('button', { name: 'Gönder', exact: true }).click();
    await expect(
      thread(peer).getByText('Bir de staj başvurusu hakkında sorum var.', { exact: true }),
    ).toBeVisible({ timeout: 4_000 });
    const peerComposer = thread(peer).getByRole('textbox', { name: 'Mesajın' });
    await peerComposer.fill('Elbette, hangi gün uygunsun?');
    await thread(peer).getByRole('button', { name: 'Gönder', exact: true }).click();
    await expect(
      thread(page).getByText('Elbette, hangi gün uygunsun?', { exact: true }),
    ).toBeVisible({ timeout: 5_000 });
    await evidence(page, '04-sohbet', info.project.name);

    const log = thread(page).getByRole('log');
    const { messageCount } = await db.conversation.findUniqueOrThrow({
      where: { id: conversation.id },
    });
    const history = Array.from({ length: 18 }, (_, index) => ({
      conversationId: conversation.id,
      senderId: bId,
      position: messageCount + index + 1,
      body: `Önceki mesaj ${index + 1}. ` + 'Görüşme ayrıntısı. '.repeat(15),
    }));
    await db.$transaction([
      db.message.createMany({ data: history }),
      db.conversation.update({
        where: { id: conversation.id },
        data: { messageCount: messageCount + history.length, lastMessageAt: new Date() },
      }),
    ]);
    await expect(log.getByText(/^Önceki mesaj 18/)).toBeInViewport({ timeout: 5_000 });
    await log.evaluate((node) => node.scrollTo(0, 0));
    await expect.poll(() => log.evaluate((node) => node.scrollTop)).toBe(0);
    await peerComposer.fill('Eski mesajları okurken gelen yanıt');
    await thread(peer).getByRole('button', { name: 'Gönder', exact: true }).click();
    const jump = thread(page).getByRole('button', { name: 'Yeni mesajlar' });
    await expect(jump).toBeVisible({ timeout: 5_000 });
    expect(await log.evaluate((node) => node.scrollTop)).toBe(0);
    await jump.click();
    await expect(
      log.getByText('Eski mesajları okurken gelen yanıt', { exact: true }),
    ).toBeInViewport();

    await page.setViewportSize({ width: 390, height: 900 });
    await composer.focus();
    await page.setViewportSize({ width: 390, height: 500 });
    await expect(page.locator('html')).toHaveAttribute('data-keyboard', 'open');
    await expect(composer).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 360, height: 720 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      360,
    );

    await page.goto(`/mesajlar/yeni?kime=${bId}`);
    await expect(page).toHaveURL(new RegExp(`/mesajlar/${conversation.id}$`));
    await page.goto('/mesajlar/yeni');
    await waitForFormReady(search);
    await search.fill(name);
    await expect(recipient).toHaveAttribute('href', `/mesajlar/${conversation.id}`);
    await recipient.click();
    await expect(page).toHaveURL(new RegExp(`/mesajlar/${conversation.id}$`));
  } finally {
    await peerContext.close();
  }
});

async function request(page: Page, body = '592 ilk mesaj isteği') {
  await loginAs(page, 'academic');
  await page.goto(`/mesajlar/yeni?kime=${bId}`);
  await waitForHydratedForm(page, 'İsteği gönder');
  await page.getByRole('textbox', { name: /Mesajın/ }).fill(body);
  await page.getByRole('button', { name: 'İsteği gönder', exact: true }).click();
  // İlk sohbet rotası geliştirme sunucusunda ilk kez derlenebilir; URL'nin kendisini bekle.
  await expect(page).toHaveURL(/\/mesajlar\/[^/?]+$/, { timeout: 20_000 });
  return db.conversation.findUniqueOrThrow({ where: { pairKey: key } });
}
async function refreshThread(page: Page) {
  await page.bringToFront();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
}

test('istek → kabul → mesaj → hafif yenileme → okundu ve silme;390/1440', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180000);
  const peerContext = await browser.newContext({ baseURL });
  try {
    await loginAs(page, 'academic');
    await page.goto(`/mesajlar/yeni?kime=${bId}`);
    await waitForHydratedForm(page, 'İsteği gönder');
    await screenshot(page, 'messaging-compose');
    await page.getByRole('textbox', { name: /Mesajın/ }).fill('592 ilk mesaj isteği');
    await page.getByRole('button', { name: 'İsteği gönder', exact: true }).click();
    await expect(page).toHaveURL(/\/mesajlar\/[^/?]+$/, { timeout: 20_000 });
    const conversation = await db.conversation.findUniqueOrThrow({ where: { pairKey: key } });
    await expect(thread(page).getByText('İsteğin gönderildi', { exact: true })).toBeVisible();
    await expect(thread(page).getByRole('textbox', { name: 'Mesajın' })).toHaveCount(0);
    expect(await db.message.count({ where: { conversationId: conversation.id } })).toBe(1);
    const peer = await peerContext.newPage();
    await loginAs(peer, 'departmentAdmin');
    await peer.goto('/mesajlar');
    await expect(peer.getByText('592 ilk mesaj isteği', { exact: true })).toBeVisible();
    await screenshot(peer, 'messaging-list');
    await peer.goto(`/mesajlar/${conversation.id}`);
    const accept = thread(peer).getByRole('button', { name: 'Kabul et', exact: true });
    await waitForFormReady(accept);
    await accept.click();
    const input = thread(peer).getByRole('textbox', { name: 'Mesajın' });
    await expect(input).toBeVisible();
    await input.fill('592 karşı tarafın cevabı');
    await thread(peer).getByRole('button', { name: 'Gönder', exact: true }).click();
    await expect(thread(peer).getByText('592 karşı tarafın cevabı', { exact: true })).toBeVisible();
    await refreshThread(page);
    await expect(thread(page).getByText('592 karşı tarafın cevabı', { exact: true })).toBeVisible({
      timeout: 20000,
    });
    await expect
      .poll(async () => (await page.request.get('/api/mesajlar/okunmamis')).json())
      .toMatchObject({ unread: 0 });
    const tail = await page.request.get(`/api/mesajlar/${conversation.id}?after=1`);
    expect(tail.status()).toBe(200);
    expect(tail.headers()['cache-control']).toContain('private, no-store');
    const data = await tail.json();
    expect(data.messages).toHaveLength(1);
    expect(data.messages[0].body).toBe('592 karşı tarafın cevabı');
    expect(data.messages[0]).not.toHaveProperty('senderId');
    await screenshot(page, 'messaging-thread');
    const composer = thread(page).getByRole('textbox', { name: 'Mesajın' });
    // Telefon genişliği sabitken odak sonrası yükseklik azalır: KeyboardState gerçek resize olayını işler.
    await page.setViewportSize({ width: 390, height: 900 });
    await composer.focus();
    await page.setViewportSize({ width: 390, height: 500 });
    await expect(page.locator('html')).toHaveAttribute('data-keyboard', 'open');
    // Odak/kaydırma sonrası aynı yerleşim ölçümünde alanın tamamı görünür olmalı.
    await expect
      .poll(async () => {
        const bounds = await composer.boundingBox();
        if (!bounds || bounds.y < 0) return Number.POSITIVE_INFINITY;
        return bounds.y + bounds.height;
      })
      .toBeLessThanOrEqual(500);
    await page.setViewportSize({ width: 390, height: 900 });
    await expect(page.locator('html')).not.toHaveAttribute('data-keyboard', 'open');
    await bubble(page, '592 ilk mesaj isteği')
      .getByRole('button', { name: 'Mesajı sil', exact: true })
      .click();
    await page
      .getByRole('dialog', { name: 'Mesaj silinsin mi?' })
      .getByRole('button', { name: 'Sil', exact: true })
      .click();
    await expect(thread(page).getByText('592 ilk mesaj isteği', { exact: true })).toHaveCount(0);
    await refreshThread(peer);
    await expect(thread(peer).getByText('Bu mesaj silindi', { exact: true })).toBeVisible({
      timeout: 20000,
    });
    expect(
      (
        await db.message.findFirstOrThrow({
          where: { conversationId: conversation.id, position: 1 },
        })
      ).body,
    ).toBeNull();
    const removal = await (
      await peer.request.get(`/api/mesajlar/${conversation.id}?after=2`)
    ).json();
    expect(removal.deletedPositions).toEqual([1]);
    const deletionQuery = new URLSearchParams({
      after: '2',
      deletedAt: removal.deletionCursor.at,
      deletedPosition: String(removal.deletionCursor.position),
    });
    const repeated = await (
      await peer.request.get(`/api/mesajlar/${conversation.id}?${deletionQuery}`)
    ).json();
    expect(repeated.deletedPositions).toEqual([]);
    // Uzun içerikle masaüstü sohbet paneli ve telefonun sabit yazma alanı ölçülür.
    await db.message.createMany({
      data: Array.from({ length: 40 }, (_, i) => ({
        conversationId: conversation.id,
        senderId: bId,
        position: i + 3,
        body: `Uzun satır ${i} ` + 'İ'.repeat(1500),
      })),
    });
    await db.conversation.update({ where: { id: conversation.id }, data: { messageCount: 42 } });
    await page.reload();
    await expect(thread(page).getByText(/^Uzun satır 39 /)).toBeVisible();
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const composer = thread(page).getByRole('textbox', { name: 'Mesajın' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      await expect(composer, `Yazma alanı ${width}px görünür kalmalı`).toBeInViewport({ ratio: 1 });
      if (width === 1440) {
        const log = thread(page).getByRole('log');
        expect(await log.evaluate((node) => node.scrollHeight > node.clientHeight)).toBe(true);
        const side = page.locator('aside').filter({ has: page.locator('#message-chats') });
        await expect(side).toBeVisible();
        const left = await side.boundingBox(),
          right = await thread(page).boundingBox();
        expect(left!.x + left!.width).toBeLessThanOrEqual(right!.x);
      }
      if (process.env.MESSAGING_EVIDENCE_DIR) {
        mkdirSync(process.env.MESSAGING_EVIDENCE_DIR, { recursive: true });
        await page.screenshot({
          path: join(process.env.MESSAGING_EVIDENCE_DIR, `messaging-long-${width}.png`),
          fullPage: false,
        });
      }
    }
  } finally {
    await peerContext.close();
  }
});

test('ret ve engel açıklanmaz; engel kaldırılır ve istek alma ayarı kapatılır', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180000);
  const peerContext = await browser.newContext({ baseURL });
  try {
    const conversation = await request(page);
    const peer = await peerContext.newPage();
    await loginAs(peer, 'departmentAdmin');
    await peer.goto(`/mesajlar/${conversation.id}`);
    const decline = thread(peer).getByRole('button', { name: 'Reddet', exact: true });
    await waitForFormReady(decline);
    await decline.click();
    await expect(peer).toHaveURL(/\/mesajlar$/);
    await page.reload();
    await expect(thread(page).getByText('İsteğin gönderildi', { exact: true })).toBeVisible();
    expect(await thread(page).innerText()).not.toMatch(/reddedildi|engellendi/i);
    await page.goto(`/mesajlar/yeni?kime=${bId}`);
    await expect(page.getByRole('textbox', { name: /Mesajın/ })).toHaveCount(0);
    await db.conversation.update({
      where: { id: conversation.id },
      data: { status: 'ACCEPTED', decidedAt: new Date() },
    });
    await peer.goto(`/mesajlar/${conversation.id}`);
    const block = thread(peer).getByRole('button', { name: 'Kişiyi engelle', exact: true });
    await waitForFormReady(block);
    await block.click();
    await peer.getByRole('dialog').getByRole('button', { name: 'Engelle', exact: true }).click();
    await expect(peer).toHaveURL(/\/mesajlar$/);
    expect((await peer.request.get(`/api/mesajlar/${conversation.id}?after=0`)).status()).toBe(404);
    await page.goto(`/mesajlar/${conversation.id}`);
    await waitForHydratedForm(page, 'Gönder');
    await thread(page).getByRole('textbox', { name: 'Mesajın' }).fill('592 engel denemesi');
    await thread(page).getByRole('button', { name: 'Gönder', exact: true }).click();
    await expect(
      page.getByText(messages.errors.codes.MESSAGE_RECIPIENT_UNAVAILABLE, { exact: true }),
    ).toBeVisible();
    expect(await db.message.count({ where: { conversationId: conversation.id } })).toBe(1);
    await peer.goto('/mesajlar/ayarlar');
    await expect(peer.getByRole('switch')).toBeVisible();
    await screenshot(peer, 'messaging-settings');
    const unblock = peer.getByRole('button', { name: /engeli kaldır/i });
    await waitForFormReady(unblock);
    await unblock.click();
    await expect
      .poll(() => db.messageBlock.count({ where: { blockerId: bId, blockedId: aId } }))
      .toBe(0);
    await peer.getByRole('switch').click();
    await expect(peer.getByRole('switch')).not.toBeChecked();
    await expect
      .poll(
        async () => (await db.user.findUniqueOrThrow({ where: { id: bId } })).messageRequestsOpen,
      )
      .toBe(false);
    await cleanup();
    await db.user.update({ where: { id: bId }, data: { messageRequestsOpen: false } });
    await page.goto(`/mesajlar/yeni?kime=${bId}`);
    await expect(page.getByRole('textbox', { name: /Mesajın/ })).toHaveCount(0);
    await page.goto(`/uye/${bId}`);
    await expect(page.getByRole('link', { name: /Mesaj gönder/i })).toHaveCount(0);
  } finally {
    await peerContext.close();
  }
});

test('şikâyet yalnız tek mesajı yöneticiye açar; karar kopyayı siler ve sohbet IDOR kapalıdır', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180000);
  const peerContext = await browser.newContext({ baseURL }),
    adminContext = await browser.newContext({ baseURL });
  try {
    const conversation = await request(page, '592 raporlanmayan ilk mesaj');
    const peer = await peerContext.newPage();
    await loginAs(peer, 'departmentAdmin');
    await peer.goto(`/mesajlar/${conversation.id}`);
    const accept = thread(peer).getByRole('button', { name: 'Kabul et', exact: true });
    await waitForFormReady(accept);
    await accept.click();
    await thread(peer)
      .getByRole('textbox', { name: 'Mesajın' })
      .fill('592 yalnız bu mesaj şikâyetli');
    await thread(peer).getByRole('button', { name: 'Gönder', exact: true }).click();
    await expect(
      thread(peer).getByText('592 yalnız bu mesaj şikâyetli', { exact: true }),
    ).toBeVisible();
    await refreshThread(page);
    await expect(
      thread(page).getByText('592 yalnız bu mesaj şikâyetli', { exact: true }),
    ).toBeVisible({ timeout: 20000 });
    await bubble(page, '592 yalnız bu mesaj şikâyetli')
      .getByRole('button', { name: 'Şikâyet et', exact: true })
      .click();
    await page
      .getByRole('dialog')
      .getByRole('textbox', { name: /Neden şikâyet/ })
      .fill('İçerik incelensin');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Şikâyeti gönder', exact: true })
      .click();
    await expect
      .poll(() =>
        db.messageReport.count({ where: { senderId: bId, reporterId: aId, status: 'OPEN' } }),
      )
      .toBe(1);
    const report = await db.messageReport.findFirstOrThrow({
      where: { senderId: bId, reporterId: aId, status: 'OPEN' },
    });
    await bubble(peer, '592 yalnız bu mesaj şikâyetli')
      .getByRole('button', { name: 'Mesajı sil', exact: true })
      .click();
    await peer.getByRole('dialog').getByRole('button', { name: 'Sil', exact: true }).click();
    await expect
      .poll(
        async () => (await db.message.findUniqueOrThrow({ where: { id: report.messageId } })).body,
      )
      .toBeNull();
    expect((await db.messageReport.findUniqueOrThrow({ where: { id: report.id } })).snapshot).toBe(
      '592 yalnız bu mesaj şikâyetli',
    );
    const admin = await adminContext.newPage();
    await loginAs(admin, 'systemAdmin');
    await admin.goto('/yonetim/sikayetler');
    const queue = admin.locator('section[aria-labelledby="message-reports-title"]');
    await expect(queue).toHaveAttribute('data-hydrated', 'true');
    await expect(queue.getByText('592 yalnız bu mesaj şikâyetli', { exact: true })).toBeVisible();
    await expect(admin.getByText('Açık şikâyet yok.', { exact: true })).toHaveCount(0);
    expect(await queue.innerText()).not.toContain('592 raporlanmayan ilk mesaj');
    expect((await admin.request.get(`/api/mesajlar/${conversation.id}?after=0`)).status()).toBe(
      404,
    );
    expect((await admin.request.get(`/api/mesajlar/${conversation.id}?after=2`)).status()).toBe(
      404,
    );
    await screenshot(admin, 'messaging-reports');
    await queue.getByRole('button', { name: 'Şikâyeti reddet', exact: true }).click();
    await admin
      .getByRole('dialog')
      .getByRole('textbox', { name: /Gerekçe/ })
      .fill('İhlal doğrulanmadı');
    await admin.getByRole('dialog').getByRole('button', { name: 'Onayla', exact: true }).click();
    await expect
      .poll(
        async () =>
          (await db.messageReport.findUniqueOrThrow({ where: { id: report.id } })).snapshot,
      )
      .toBe(messages.privacyScreens.erasedPersonalText);
  } finally {
    await peerContext.close();
    await adminContext.close();
  }
});

test('onaylı randevuda istek kapalıyken doğrudan mesaj; randevu giriş noktası korunur', async ({
  page,
}) => {
  test.setTimeout(120000);
  const menteeId = seedUserId('student'),
    mentorId = seedUserId('alumniMentor'),
    pairKey = [menteeId, mentorId].sort().join(':');
  const old = await db.user.findUniqueOrThrow({
    where: { id: mentorId },
    select: { messageRequestsOpen: true },
  });
  const appointment = await db.appointment.create({
    data: {
      mentorId,
      menteeId,
      startsAt: new Date('2040-06-17T10:00:00Z'),
      endsAt: new Date('2040-06-17T10:30:00Z'),
      expiresAt: new Date('2040-06-16T10:00:00Z'),
      decidedAt: new Date(),
      status: 'CONFIRMED',
      mode: 'ONLINE',
    },
  });
  try {
    await db.user.update({ where: { id: mentorId }, data: { messageRequestsOpen: false } });
    await loginAs(page, 'student');
    await page.goto(`/randevular/${appointment.id}`);
    const link = page.getByRole('link', { name: /Mesaj gönder/i });
    await expect(link).toBeVisible();
    await link.click();
    await waitForHydratedForm(page, 'Gönder');
    await page.getByRole('textbox', { name: /Mesajın/ }).fill('592 randevudan doğrudan mesaj');
    await page.getByRole('button', { name: 'Gönder', exact: true }).click();
    await expect(page).toHaveURL(/\/mesajlar\/[^/?]+$/, { timeout: 20_000 });
    expect((await db.conversation.findUniqueOrThrow({ where: { pairKey } })).status).toBe(
      'ACCEPTED',
    );
    await expect(thread(page).getByRole('textbox', { name: 'Mesajın' })).toBeVisible();
  } finally {
    const c = await db.conversation.findUnique({ where: { pairKey }, select: { id: true } });
    if (c)
      await db.inAppNotification.deleteMany({ where: { kind: 'messageRequest', refId: c.id } });
    await db.conversation.deleteMany({ where: { pairKey } });
    await db.appointment.delete({ where: { id: appointment.id } });
    await db.user.update({
      where: { id: mentorId },
      data: { messageRequestsOpen: old.messageRequestsOpen },
    });
  }
});

test('klavye açılırken yazma alanı görünür, sonrasında kullanıcı kaydırdığı yerde kalır', async ({
  page,
}) => {
  const now = new Date();
  const conversation = await db.conversation.create({
    data: {
      pairKey: key,
      initiatorId: aId,
      status: 'ACCEPTED',
      decidedAt: now,
      lastMessageAt: now,
      messageCount: 24,
      members: { create: [{ userId: aId }, { userId: bId }] },
      messages: {
        create: Array.from({ length: 24 }, (_, index) => ({
          senderId: bId,
          position: index + 1,
          body: `Örnek mesaj ${index + 1}. ` + 'Deneyim hakkında kısa bir not. '.repeat(8),
        })),
      },
    },
  });
  await page.setViewportSize({ width: 390, height: 900 });
  await loginAs(page, 'academic');
  await page.goto(`/mesajlar/${conversation.id}`, { waitUntil: 'networkidle' });
  const composer = thread(page).getByRole('textbox', { name: 'Mesajın' });
  await waitForFormReady(composer);
  await composer.focus();
  await page.setViewportSize({ width: 390, height: 500 });
  await expect(page.locator('html')).toHaveAttribute('data-keyboard', 'open');
  await expect(composer).toBeInViewport({ ratio: 1 });

  await page.evaluate(() => {
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: -8000 }));
    window.scrollTo(0, 0);
  });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.setViewportSize({ width: 390, height: 548 });
  await expect(page.locator('html')).toHaveAttribute('data-keyboard', 'open');
  await expect(composer).toBeFocused();
  const scrollY = await page.evaluate(
    () =>
      new Promise<number>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.scrollY))),
      ),
  );
  expect(scrollY).toBe(0);
});
