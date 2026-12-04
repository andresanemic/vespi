import { chooseLanguage } from './fixtures/choose-language.mjs';
// Run npm run build first, then node tests/contributions-profile-mobile.mjs --built.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { stat } from 'node:fs/promises';
import { Keypair } from '@stellar/stellar-sdk/base';
import { chromium } from 'playwright';
import next from 'next';
import { expect } from '@playwright/test';

assert.ok(process.argv.includes('--built'), 'Run npm run build first, then pass --built.');
const build = await stat(new URL('../' + (process.env.VESPI_PREVIEW_DIST || '.next') + '/BUILD_ID', import.meta.url));
for (const source of ['page.tsx', 'ProfileView.tsx']) {
  const file = await stat(new URL('../src/app/app/perfil/[account]/' + source, import.meta.url));
  assert.ok(build.mtimeMs >= file.mtimeMs, 'The profile changed after npm run build. Build again before running this test.');
}

const account = Keypair.random().publicKey();
const missing = Keypair.random().publicKey();
const profilePath = '/app/perfil/' + account;
const alias = 'Participante Vespi';
const registry = 'https://profile-fixture.invalid';
const registryMainnet = 'https://profile-fixture-mainnet.invalid';
let unavailable = false;
// Andrés's account (fixed handle «andresanemic»): its mainnet profile is unpublished until the test publishes it.
const andres = 'GDQM65PI4KNF77PBPQAWY77CPHD67O5KJ235BMKZR4FZ33SETRCVFYXY';
let andresPublished = false;

process.env.CONTRIB_KV_REST_API_URL = registry;
process.env.CONTRIB_KV_REST_API_TOKEN = 'profile-fixture';
process.env.CONTRIB_KV_MAINNET_REST_API_URL = registryMainnet;
process.env.CONTRIB_KV_MAINNET_REST_API_TOKEN = 'profile-fixture-mainnet';
const fetchNetwork = globalThis.fetch;
globalThis.fetch = async (input, options) => {
  if (String(input) !== registry && String(input) !== registryMainnet) return fetchNetwork(input, options);
  const [command, , key] = JSON.parse(options.body);
  if (command === 'ZRANGEBYLEX') return Response.json({ result: [] });
  assert.equal(command, 'HGET');
  if (unavailable) return new Response(null, { status: 503 });
  if (String(input) === registryMainnet) return Response.json({ result: andresPublished && key === andres ? 'andresanemic' : null });
  return Response.json({ result: key === account ? alias : null });
};

const app = next({ dev: false });
const server = createServer(app.getRequestHandler());
let browser;
try {
  await app.prepare();
  server.listen(0, 'localhost');
  await once(server, 'listening');
  const origin = 'http://localhost:' + server.address().port;
  browser = await chromium.launch({ executablePath: process.env.VESPI_CHROMIUM });
  const context = await browser.newContext({
    viewport: { width: 375, height: 650 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  assert.equal((await page.goto(origin + profilePath)).status(), 200);
  await page.getByRole('heading', { name: alias }).waitFor();
  await page.getByText('Todavía no hay aportes públicos confirmados.', { exact: true }).waitFor();
  await page.getByText(account, { exact: true }).waitFor();
  await expect(page.locator('.v-app .v-top')).toBeVisible();
  await chooseLanguage(page, 'en');
  await page.getByRole('button', { name: 'Copy profile link' }).click();
  await page.getByRole('status').filter({ hasText: 'Link copied.' }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), origin + profilePath + '?lang=en');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  // Rediseño week 4: a visitor sees the account's contribution signatures, read-only, from the existing activity.
  const signed = [
    { root: 'r1', digest: 'a'.repeat(64), action: 'ACCEPT', head: 'a'.repeat(64), state: 'ACCEPT', createdAt: '2026-12-01T17:48:35.000Z', statement: 'Acepto este aporte.', context: 'Registrar la verificación independiente' },
    { root: 'r2', digest: 'b'.repeat(64), action: 'REQUEST', head: 'b'.repeat(64), state: 'REQUEST', createdAt: '2026-11-24T16:39:20.000Z', statement: 'Pido ayuda.', context: 'Feedback general de mi app' },
  ];
  let activityUrls = [];
  await page.route('**/api/contributions/activity/**', route => {
    activityUrls.push(route.request().url());
    return route.fulfill({ json: { cursor: '0', entries: signed } });
  });
  await page.goto(origin + profilePath);
  const signatures = page.getByRole('region', { name: 'Firmas de aportes' });
  await expect(signatures.getByRole('listitem')).toHaveCount(2);
  await expect(signatures.getByRole('listitem').first()).toContainText('Aceptó un aporte');
  await expect(signatures.getByRole('listitem').first()).toContainText('Aceptado por las dos personas');
  await expect(signatures.getByRole('listitem').first()).toContainText('Registrar la verificación independiente');
  await expect(signatures.getByRole('listitem').first().locator('time')).toHaveText('01-12-2026');
  await expect(signatures.getByRole('listitem').nth(1)).toContainText('Falta la entrega');
  assert.equal(await signatures.getByRole('link').first().getAttribute('href'), '/app?receipt=' + 'a'.repeat(64) + '&lang=es');
  assert.match(activityUrls[0], new RegExp('/api/contributions/activity/' + account));
  // On mainnet the same list asks mainnet and its links keep the network.
  andresPublished = true;
  await page.goto(origin + '/app/perfil/' + andres + '?network=mainnet');
  await expect(signatures.getByRole('listitem')).toHaveCount(2);
  andresPublished = false;
  assert.ok(activityUrls.some(url => url.includes('network=mainnet')));
  assert.match(await signatures.getByRole('link').first().getAttribute('href'), /network=mainnet/);
  // No signatures, an account mainnet doesn't admit (403) and a failure each say so without breaking the profile.
  await page.unroute('**/api/contributions/activity/**');
  await page.route('**/api/contributions/activity/**', route => route.fulfill({ json: { cursor: '0', entries: [] } }));
  await page.goto(origin + profilePath);
  await expect(signatures.getByText('Todavía no hay firmas de aportes en esta cuenta.')).toBeVisible();
  await page.unroute('**/api/contributions/activity/**');
  await page.route('**/api/contributions/activity/**', route => route.fulfill({ status: 403, body: '' }));
  andresPublished = true;
  await page.goto(origin + '/app/perfil/' + andres + '?network=mainnet');
  await expect(signatures.getByText('Todavía no hay firmas de aportes en esta cuenta.')).toBeVisible();
  andresPublished = false;
  await page.unroute('**/api/contributions/activity/**');
  await page.route('**/api/contributions/activity/**', route => route.fulfill({ status: 503, body: '' }));
  await page.goto(origin + profilePath);
  await expect(signatures.getByRole('alert')).toHaveText('No pudimos cargar las firmas.');
  await page.getByRole('heading', { name: alias }).waitFor();
  await page.unroute('**/api/contributions/activity/**');

  assert.equal((await page.goto(origin + '/app/perfil/' + missing)).status(), 404);
  await page.getByRole('heading', { name: 'Perfil no encontrado' }).waitFor();
  await page.getByText('Esta cuenta de Stellar todavía no tiene un perfil publicado en esta red.').waitFor();
  // Rediseño week 4: unknown names and broken accounts explain how profile links work.
  assert.equal((await page.goto(origin + '/app/perfil/invalid')).status(), 404);
  await page.getByText('No conocemos el nombre «invalid».', { exact: false }).waitFor();
  await page.getByRole('link', { name: 'Ir a Vespi Contributions' }).waitFor();
  assert.equal((await page.goto(origin + '/app/perfil/' + missing.slice(0, -2))).status(), 404);
  await page.getByText('El enlace no tiene una cuenta de Stellar completa.', { exact: false }).waitFor();
  assert.equal((await page.goto(origin + '/app/perfil/nadie?lang=en')).status(), 404);
  await page.getByText('We do not know the name “nadie”.', { exact: false }).waitFor();
  // The handle «andresanemic» (fixed list) always opens its account on mainnet, whatever the default network.
  const handled = await page.request.get(origin + '/app/perfil/AndresAnemic?lang=en', { maxRedirects: 0 });
  assert.equal(handled.status(), 307);
  assert.equal(handled.headers().location, '/app/perfil/' + andres + '?lang=en&network=mainnet');
  const fromTestnet = await page.request.get(origin + '/app/perfil/andresanemic?network=testnet', { maxRedirects: 0 });
  assert.equal(fromTestnet.headers().location, '/app/perfil/' + andres + '?network=mainnet');
  // Without a published name on mainnet the wallet is the name: the profile opens with its signatures.
  assert.equal((await page.goto(origin + '/app/perfil/andresanemic')).status(), 200);
  await page.getByRole('heading', { name: 'GDQM…FYXY' }).waitFor();
  await page.getByText(andres, { exact: true }).waitFor();
  assert.equal(await page.locator('header .mobile-network-label').innerText(), 'Mainnet');
  // Once he publishes it, the same address shows the profile.
  andresPublished = true;
  assert.equal((await page.goto(origin + '/app/perfil/andresanemic')).status(), 200);
  await page.getByRole('heading', { name: 'andresanemic' }).waitFor();
  await page.getByText(andres, { exact: true }).waitFor();
  assert.equal(await page.locator('header .mobile-network-label').innerText(), 'Mainnet');
  andresPublished = false;

  unavailable = true;
  await page.goto(origin + profilePath);
  await page.getByRole('heading', { name: 'No pudimos cargar el perfil' }).waitFor();
  unavailable = false;
  await page.getByRole('button', { name: 'Volver a intentar' }).click();
  await page.getByRole('heading', { name: alias }).waitFor();
  console.log('Public profile: registered, copied, missing, invalid, unknown handle, andresanemic on mainnet (unpublished and published) and retry passed.');
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await app.close();
}
process.exit(0);
