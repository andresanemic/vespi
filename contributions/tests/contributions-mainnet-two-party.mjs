import { chromium, expect } from 'playwright/test';
import { Keypair } from '@stellar/stellar-sdk/base';
import { chainFixture, fixtureAccounts } from './fixtures/contributions-chain.mjs';

const origin = process.env.VESPI_APP_URL ?? 'http://localhost:3470';
const browser = await chromium.launch({ executablePath: process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const fixture = chainFixture('mainnet', { requestStatement: 'Solicitud ficticia de revisión', contributionText: 'Entrega ficticia: (https://communityfund.stellar.org/). javascript:alert(1)', comment: null });
const [request, delivery] = fixture.records;
const other = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 34)).publicKey();

async function open(account, target, head, suffix = '') {
  const reads = new Map();
  const context = await browser.newContext({ locale: 'es-CL' });
  if (account) await context.addInitScript(account => localStorage.setItem('vespi-contributions:identity:v1', JSON.stringify({ account, displayName: 'Cuenta de prueba' })), account);
  await context.route('**/api/contributions/**', route => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.includes('/chains/')) return route.fulfill({ json: { request: fixture.root, head: head.index.digest, kind: head.receipt.kind } });
    if (path.includes('/receipts/')) {
      const match = fixture.records.find(receipt => path.endsWith(receipt.index.digest));
      if (!match) return route.fulfill({ status: 404, json: {} });
      return url.searchParams.get('format') === 'index'
        ? route.fulfill({ json: match.index })
        : route.fulfill({ body: match.bytes, contentType: 'application/json' });
    }
    if (path.endsWith('/network')) return route.fulfill({ json: { mainnet: true } });
    if (path.endsWith('/voice')) return route.fulfill({ json: { voice: false } });
    if (path.includes('/activity/')) return route.fulfill({ json: { entries: [], cursor: '0' } });
    return route.fulfill({ status: 404, json: {} });
  });
  await context.route('https://horizon.stellar.org/**', route => {
    const path = new URL(route.request().url()).pathname;
    const matched = fixture.records.find(receipt => path.endsWith(receipt.index.txHash));
    if (matched) reads.set(path, (reads.get(path) ?? 0) + 1);
    return route.fulfill(matched ? { json: matched.horizon, headers: { 'access-control-allow-origin': '*' } } : { status: 404, json: {} });
  });
  await context.route('https://communityfund.stellar.org/**', route => route.fulfill({ body: 'Archivo de prueba', contentType: 'text/plain' }));
  const page = await context.newPage();
  await page.goto(origin + '/app?continue=' + target.index.digest + '&network=mainnet&lang=es' + suffix);
  return { page, context, reads };
}

try {
  for (const target of [request, delivery]) {
    const { page, context, reads } = await open(other, target, target);
    await expect(page.getByRole('heading', { name: 'Solo lectura' })).toBeVisible();
    const notice = page.locator('.v-contribution-readonly');
    await expect(notice).toBeVisible();
    if (target === request) {
      await expect(notice).toContainText('pídele a quien lo solicitó una invitación para tu cuenta');
    } else {
      await expect(notice).toContainText('Solo quien pidió el aporte puede aceptar esta entrega.');
      await expect(notice).not.toContainText('invitación');
    }
    await expect(notice.getByRole('link')).toHaveCount(0);
    await expect(notice.getByRole('button')).toHaveCount(0);
    await expect(page.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Firmar entrega|Firmar aceptación/ })).toHaveCount(0);
    if (target === delivery) {
      const quote = page.locator('.v-contribution-text').filter({ hasText: 'Entrega ficticia:' });
      await expect(quote).toHaveText(delivery.receipt.statement);
      await expect(quote).toHaveCSS('user-select', 'text');
      await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
      const noticeText = notice.getByText('Solo quien pidió el aporte puede aceptar esta entrega.');
      await noticeText.scrollIntoViewIfNeeded();
      const textLine = await noticeText.evaluate(node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const box = range.getBoundingClientRect();
        return { left: box.left, right: box.right, y: box.top + box.height / 2 };
      });
      await page.mouse.move(textLine.left - 1, textLine.y);
      await page.mouse.down();
      await page.mouse.move(textLine.right + 2, textLine.y, { steps: 20 });
      await page.mouse.up();
      await page.keyboard.press('Control+c');
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Solo quien pidió el aporte puede aceptar esta entrega.');
      await quote.evaluate(element => {
        const selection = getSelection();
        const range = document.createRange();
        range.selectNodeContents(element);
        selection.removeAllRanges();
        selection.addRange(range);
      });
      await page.keyboard.press('Control+c');
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(delivery.receipt.statement);
      await page.evaluate(() => getSelection().removeAllRanges());
      await expect(quote.locator('a')).toHaveCount(1);
      const link = quote.getByRole('link', { name: 'https://communityfund.stellar.org/' });
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      const newTab = context.waitForEvent('page');
      await link.click();
      const opened = await newTab;
      await expect(opened).toHaveURL('https://communityfund.stellar.org/');
      await expect(page.getByRole('heading', { name: 'Solo lectura' })).toBeVisible();
      await opened.close();
      expect(reads.get('/transactions/' + delivery.index.txHash)).toBe(1);
      expect(reads.get('/transactions/' + request.index.txHash)).toBe(1);
    }
    await context.close();
  }
  const { page, context } = await open(fixtureAccounts.requester, delivery, delivery);
  await expect(page.getByRole('heading', { name: 'Revisa el aporte que recibiste' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Firmar aceptación' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Firmar entrega' })).toHaveCount(0);
  await context.close();
  const invite = await open(null, request, request, '&permiso=entrega#assignment=' + 'a'.repeat(128));
  await expect(invite.page.getByText('Entra con la cuenta invitada.', { exact: false })).toBeVisible();
  await expect(invite.page.getByRole('button', { name: /^Crear/ })).toHaveCount(0);
  await invite.context.close();
  console.log('PASS: terceros solo leen; el solicitante ve la aceptación de una entrega confirmada.');
} finally { await browser.close(); }
