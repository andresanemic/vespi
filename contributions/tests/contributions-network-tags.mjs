import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';
import { fixtureAccounts } from './fixtures/contributions-chain.mjs';

const origin = process.env.VESPI_APP_URL ?? 'http://localhost:3453';
const browser = await chromium.launch({ executablePath: process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const entries = ['REQUEST', 'CONTRIBUTE', 'ACCEPT'].map((action, index) => ({
  root: String(index + 1).repeat(64), digest: String(index + 4).repeat(64), head: String(index + 4).repeat(64),
  state: action, action, statement: 'Registro ficticio con un título largo que debe envolver sin desplazar las etiquetas de red.',
  context: 'Registro ficticio con un título largo que debe envolver sin desplazar las etiquetas de red.', createdAt: '2026-12-03T12:00:00Z',
}));
try {
  for (const network of ['testnet', 'mainnet']) for (const lang of ['es', 'en']) {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    let failedNetwork;
    const activityRequests = [];
    await context.addInitScript(account => localStorage.setItem('vespi-contributions:identity:v1', JSON.stringify({ account, displayName: 'Cuenta ficticia' })), fixtureAccounts.requester);
    await context.route('**/api/contributions/**', route => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      if (path.includes('/activity/')) {
        const source = url.searchParams.get('network') ?? 'testnet';
        activityRequests.push(source);
        if (source === failedNetwork) return route.fulfill({ status: 503, json: {} });
      }
      return route.fulfill({ json: path.includes('/activity/') ? { entries, cursor: '0' } : path.endsWith('/network') ? { mainnet: true } : {} });
    });
    const page = await context.newPage();
    for (const filter of ['me-toca', 'esperando', 'escritas']) {
      await page.goto(`${origin}/app/aportes?lang=${lang}&network=${network}&filtro=${filter}`);
      await expect(page.locator('.v-fila').first()).toBeVisible();
      const rows = page.locator('.v-fila');
      await expect(rows).toHaveCount(filter === 'escritas' ? 6 : 1);
      await expect(page.locator('.v-pill[data-network]')).toHaveCount(await rows.count());
      if (filter === 'escritas') {
        await expect(page.locator('.v-pill[data-turno]')).toHaveCount(6);
        for (const source of ['testnet', 'mainnet']) {
          await expect(page.locator('.v-pill[data-network='+source+']')).toHaveCount(3);
          for (const row of await rows.filter({ has: page.locator('[data-network='+source+']') }).all()) {
            const url = new URL(await row.locator('a').getAttribute('href'), origin);
            assert.equal(url.searchParams.get('network') ?? 'testnet', source);
          }
        }
      } else await expect(page.locator('.v-pill[data-network]')).toHaveText(Array(await rows.count()).fill(network === 'mainnet' ? 'Mainnet' : 'Testnet'));
      for (const width of [1440, 375]) for (const theme of ['light', 'dark']) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        const bounds = await rows.first().locator('.v-fila-etiquetas').boundingBox();
        assert.ok(bounds.width > 0 && bounds.x >= 0 && bounds.x + bounds.width <= width);
        if (lang === 'es' && filter === 'escritas') await page.screenshot({ path: `output/pulido-final-qa/red-${network}-${width}-${theme}.png` });
      }
    }
    const healthyNetwork = network;
    failedNetwork = network === 'mainnet' ? 'testnet' : 'mainnet';
    const source = failedNetwork === 'mainnet' ? 'Mainnet' : 'Testnet';
    await page.reload();
    const url = page.url();
    await expect(page.locator('.v-pill[data-network='+healthyNetwork+']')).toHaveCount(3);
    await expect(page.locator('.v-pill[data-network='+failedNetwork+']')).toHaveCount(0);
    await expect(page.locator('p[role=alert]')).toContainText(source);
    await expect(page.locator('.v-vacio')).toHaveCount(0);
    const check = page.getByRole('button', { name: lang === 'es' ? 'Reintentar consulta de '+source : 'Retry '+source+' lookup', exact: true });
    await expect(check).toBeVisible();
    const calls = activityRequests.length;
    const recoveringNetwork = failedNetwork;
    failedNetwork = undefined;
    await check.click();
    await expect(page.locator('.v-pill[data-network='+recoveringNetwork+']')).toHaveCount(3);
    assert.deepEqual(activityRequests.slice(calls), [recoveringNetwork]);
    assert.equal(page.url(), url);
    await context.close();
  }
  console.log('PASS: one correct network tag per row in pending, waiting and records; existing status retained, ES/EN, both networks, desktop/mobile and light/dark.');
} finally { await browser.close(); }
