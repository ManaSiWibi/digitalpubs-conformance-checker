import { expect, test, type Page } from '@playwright/test';
import { epub, pdf } from './fixtures';

const choose = (page: Page, name: string, bytes: Uint8Array) =>
  page.locator('input[type=file]').setInputFiles({ name, mimeType: '', buffer: Buffer.from(bytes) });

const card = (page: Page, name: string) => page.locator('article').filter({ hasText: name });

test('checks EPUB and PDF on the device: no upload, no other origin, no CSP violation', async ({ page, baseURL }) => {
  const badRequests: string[] = [];
  const errors: string[] = [];
  page.context().on('request', (request) => {
    const url = request.url();
    const local = url.startsWith(baseURL!) || url.startsWith('blob:');
    if (!local || request.method() !== 'GET') badRequests.push(`${request.method()} ${url}`);
  });
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await choose(page, 'good.epub', epub());
  await expect(card(page, 'good.epub')).toContainText('EPUB (EPUBCheck): passed');
  await choose(page, 'bad.pdf', pdf());
  await expect(card(page, 'bad.pdf')).toContainText('PDF/UA-1: failed');
  await choose(page, 'broken.pdf', new TextEncoder().encode('nope'));
  await expect(card(page, 'broken.pdf')).toContainText('Could not check');
  await choose(page, 'notes.txt', new TextEncoder().encode('x'));
  await expect(card(page, 'notes.txt')).toContainText('Only .pdf and .epub');

  const download = page.waitForEvent('download');
  await card(page, 'bad.pdf').getByRole('button', { name: 'Download JSON report' }).click();
  expect((await download).suggestedFilename()).toBe('bad.pdf.report.json');

  expect(badRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('accepts a dropped file, and the licence link shows the notices under the service worker', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Ready to work offline.')).toBeVisible();
  await page.reload();

  const dataTransfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['x'], 'dropped.txt'));
    return transfer;
  });
  await page.locator('.drop').dispatchEvent('drop', { dataTransfer });
  await expect(card(page, 'dropped.txt')).toContainText('Only .pdf and .epub');

  await page.getByRole('link', { name: 'Third-party licences' }).click();
  await expect(page.locator('body')).toContainText('BSD 3-Clause License');
});

test('cancelling a check leaves the checker usable', async ({ page }) => {
  await page.goto('/');
  await choose(page, 'first.epub', epub());
  await card(page, 'first.epub').getByRole('button', { name: 'Cancel' }).click();
  await expect(card(page, 'first.epub')).toContainText('Cancelled');
  await choose(page, 'second.epub', epub());
  await expect(card(page, 'second.epub')).toContainText('passed');
});

test('works with the network off after the first visit', async ({ page, context, browserName }) => {
  // Playwright's WebKit fails every navigation while offline, service worker or not.
  test.skip(browserName === 'webkit', 'offline emulation is not usable in Playwright WebKit');
  await page.goto('/');
  await expect(page.getByText('Ready to work offline.')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await choose(page, 'good.epub', epub());
  await expect(card(page, 'good.epub')).toContainText('passed');
  await choose(page, 'bad.pdf', pdf());
  await expect(card(page, 'bad.pdf')).toContainText('PDF/UA-1: failed');
});
