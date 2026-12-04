import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';
import { fixtureAccounts } from './fixtures/contributions-chain.mjs';

const origin = process.env.VESPI_APP_URL ?? 'http://127.0.0.1:3470';
const browser = await chromium.launch({ executablePath: process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const paths = { inicio: '/app', aportes: '/app/aportes', perfil: '/app/perfil' };

try {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion });
    await context.addInitScript(account => localStorage.setItem('vespi-contributions:identity:v1', JSON.stringify({ account, displayName: 'Participante' })), fixtureAccounts.requester);
    await context.route('**/api/contributions/**', route => {
      const path = new URL(route.request().url()).pathname;
      return route.fulfill({ json: path.includes('/activity/') ? { entries: [], cursor: '0' } : path.endsWith('/network') ? { mainnet: true } : path.endsWith('/voice') ? { voice: false } : {} });
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(origin + '/app?lang=es&network=mainnet');
      await expect(page.locator('[data-vista=inicio]')).toBeVisible();
      await page.evaluate(() => {
        const top = document.querySelector('.v-top');
        const side = document.querySelector('.v-lateral');
        const workspace = document.querySelector('.v-main');
        const garden = document.querySelector('.v-jardin-interactivo');
        const visible = element => element && element.getClientRects().length && getComputedStyle(element).visibility === 'visible';
        const states = new Set();
        window.sectionFrames = states;
        function record() {
          const panel = document.querySelector('.v-en-shell[data-vista]');
          const active = document.querySelector('.v-lateral [aria-current="page"]');
          if (!visible(top) || !visible(side) || !visible(workspace) || (garden && !visible(garden))) states.add('shell lost ' + location.pathname);
          if (document.querySelector('.v-preentrada, .v-ingreso')) states.add('entry painted ' + location.pathname);
          if (visible(panel) && (panel.dataset.vista !== active?.dataset.section || active?.pathname !== location.pathname)) {
            states.add(location.pathname + ' showing ' + panel.dataset.vista + ' with ' + active?.dataset.section);
          }
          requestAnimationFrame(record);
        }
        requestAnimationFrame(record);
      });
      for (const section of ['aportes', 'perfil', 'inicio', 'perfil', 'aportes']) {
        await page.locator('.v-lateral [data-section=' + section + ']').click();
        await expect(page).toHaveURL(origin + paths[section] + '?lang=es&network=mainnet');
        await expect(page.locator('[data-vista=' + section + ']')).toBeVisible();
      }
      await page.goBack();
      await expect(page.locator('[data-vista=perfil]')).toBeVisible();
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.deepEqual(await page.evaluate(() => [...window.sectionFrames]), []);
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  }
  console.log('PASS: escritorio conserva fondo y navegación, y nunca pinta otra sección al navegar o volver.');
} finally { await browser.close(); }
