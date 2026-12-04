// Rediseño week 4. Start Next dev (VESPI_APP_URL, default http://localhost:3235). HTTP responses are fixtures.
// Covers: every shell link keeps lang and a non-default network, and every old /app address still opens.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { Keypair } from '@stellar/stellar-sdk/base';

const origin = process.env.VESPI_APP_URL ?? 'http://localhost:3235';
const browser = await chromium.launch({ executablePath: process.env.VESPI_CHROMIUM });
const person = { account: Keypair.random().publicKey(), displayName: 'Participante' };
const json = (route, data, status = 200) => route.fulfill({ json: data, status });

async function newPage(width) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, locale: 'es-CL' });
  await context.addInitScript(identity => localStorage.setItem('vespi-contributions:identity:v1', JSON.stringify(identity)), person);
  await context.route('**/api/contributions/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/voice')) return json(route, { voice: false });
    if (path.endsWith('/network')) return json(route, { mainnet: true });
    if (path.includes('/profiles/')) return json(route, person);
    if (path.includes('/activity/')) return json(route, { cursor: '0', entries: [] });
    if (path.endsWith('/encounters')) return json(route, { ok: true, cursor: '0', entries: [] });
    return json(route, {}, 404);
  });
  return context.newPage();
}

async function shellLinks(page) {
  return page.locator('.v-app a[href^="/app"]').evaluateAll(links => links.map(link => link.getAttribute('href')));
}

try {
  for (const width of [1440, 390]) {
    const page = await newPage(width);
    for (const [lang, network] of [['es', 'testnet'], ['en', 'testnet'], ['es', 'mainnet'], ['en', 'mainnet']]) {
      for (const path of ['/app', '/app/aportes', '/app/perfil', '/app?vista=aportes']) {
        const query = new URLSearchParams({ lang });
        if (network === 'mainnet') query.set('network', 'mainnet');
        await page.goto(origin + path + (path.includes('?') ? '&' : '?') + query, { waitUntil: 'networkidle' });
        await page.locator('.v-app nav a').first().waitFor({ state: 'attached' });
        const hrefs = await shellLinks(page);
        assert.ok(hrefs.length >= 3, path + ' shows the shell links');
        for (const href of hrefs) {
          const url = new URL(href, origin);
          assert.equal(url.searchParams.get('lang'), lang, href + ' keeps lang on ' + path);
          assert.equal(url.searchParams.get('network'), network === 'mainnet' ? 'mainnet' : null, href + ' keeps network on ' + path);
        }
      }
    }
    await page.context().close();
  }

  const page = await newPage(390);
  const digest = 'a'.repeat(64);
  const sections = [
    ['/app', 'Inicio'], ['/app?lang=es', 'Inicio'], ['/app/aportes?lang=es', 'Mis aportes'], ['/app/perfil?lang=es', 'Mi perfil'],
    ['/app?vista=aportes', 'Mis aportes'], ['/app?vista=aportes&lang=es&network=mainnet', 'Mis aportes'], ['/app?vista=encuentros', 'Mis aportes'],
    ['/app?vista=aportes&accion=pedir', '¿Qué aporte necesitas?'], ['/app/pedir?lang=es', '¿Qué aporte necesitas?'],
  ];
  for (const [path, heading] of sections) {
    const response = await page.goto(origin + path, { waitUntil: 'networkidle' });
    assert.equal(response.status(), 200, path);
    await page.getByRole('heading', { name: heading, level: 1 }).waitFor();
    const now = new URL(page.url());
    // The compose flow writes its own state (accion=pedir) into the address, as it did before the redesign.
    if (now.pathname === '/app/pedir') assert.equal(now.searchParams.get('lang'), 'es');
    else assert.equal(now.pathname + now.search, path, path + ' keeps its address');
  }
  // Flow addresses keep their meaning: they open the flow screen, never a 404.
  for (const path of ['/app?receipt=' + digest, '/app?continue=' + digest, '/app?observe=' + digest, '/app?mutual=' + digest + '&return=' + digest,
    '/app?back=' + digest + '&vista=aportes&accion=pedir', '/app/aportes/' + digest, '/app/aportes/' + digest + '?vista=recibo',
    '/app?vista=registro', '/app?vista=como', '/app?vista=ejemplo', '/app?vista=borrador-encuentro', '/app?encuentro=' + 'f'.repeat(32),
    '/app?evento=yerko', '/app?vista=aportes&accion=recibi&permiso=borrador']) {
    const response = await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    assert.equal(response.status(), 200, path);
  }
  const moved = await page.goto(origin + '/app?vista=aportes&accion=recibi&lang=es', { waitUntil: 'domcontentloaded' });
  assert.equal(moved.status(), 200);
  assert.equal(new URL(page.url()).searchParams.get('vista'), 'registro', 'accion=recibi without a draft still moves to the registration wizard');
  assert.equal((await page.goto(origin + '/app/aportes/no-es-un-digest')).status(), 404);
  console.log('Shell links keep lang and network at 1440 and 390; old /app addresses open their screens.');
} finally {
  await browser.close();
}
