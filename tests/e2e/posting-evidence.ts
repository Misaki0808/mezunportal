import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import sharp from 'sharp';

export async function capturePostingEvidence(page: Page, info: TestInfo, label: string) {
  const directory = process.env.POSTING_EVIDENCE_DIR;
  if (!directory) return;
  const viewport = page.viewportSize()!;
  const scheme = await page.evaluate(() =>
    matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  );
  for (const { width, height } of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      await page.screenshot({
        path: join(directory, info.project.name, `${label}-${width}x${height}-${colorScheme}.png`),
        scale: 'css',
      });
    }
  }
  await page.setViewportSize(viewport);
  await page.emulateMedia({ colorScheme: scheme });
}

function luminance(rgb: number[]) {
  const linear = rgb.map((value) => {
    const normal = value / 255;
    return normal <= 0.04045 ? normal / 12.92 : ((normal + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

export async function measureCompanyTheme(page: Page, info: TestInfo) {
  const directory = process.env.POSTING_EVIDENCE_DIR;
  if (!directory) return;
  const evidence = join(directory, info.project.name);
  const regions = await page.evaluate(() => {
    const rectangle = (element: HTMLElement) => {
      const bounds = document.createRange();
      bounds.selectNodeContents(element);
      const { x, y, width, height } = bounds.getBoundingClientRect();
      return {
        x: Math.floor(x),
        y: Math.floor(y),
        width: Math.floor(width),
        height: Math.floor(height),
      };
    };
    return {
      menu: rectangle(document.querySelector<HTMLElement>('nav a[href="/firma"]')!),
      heading: rectangle(document.querySelector<HTMLElement>('main h1')!),
    };
  });
  const rows = [];
  await page.emulateMedia({ colorScheme: 'light' });
  for (const colorScheme of ['dark', 'light'] as const) {
    await page.emulateMedia({ colorScheme });
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
    const shot = await page.screenshot({
      path: join(evidence, `firma-sistem-${colorScheme}-iki-kare.png`),
      scale: 'css',
    });
    for (const [area, { x, y, width, height }] of Object.entries(regions)) {
      const { data, info: layout } = await sharp(shot)
        .extract({ left: x, top: y, width, height })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const frequency = new Map<string, number>();
      for (let i = 0; i < data.length; i += layout.channels) {
        const pixel = data.subarray(i, i + 3).toString('hex');
        frequency.set(pixel, (frequency.get(pixel) ?? 0) + 1);
      }
      const shades = [...frequency].sort((a, b) => b[1] - a[1]).slice(0, 2);
      const [a = 0, b = 0] = shades.map(([hex]) => luminance([...Buffer.from(hex, 'hex')]));
      rows.push({
        colorScheme,
        area,
        shades,
        ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      });
    }
  }
  await writeFile(join(evidence, 'firma-kontrast.json'), JSON.stringify(rows, null, 2));
  return rows;
}
