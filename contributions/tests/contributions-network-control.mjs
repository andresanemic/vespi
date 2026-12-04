// Rediseño week 4 (pieza 2). Start Next dev (VESPI_APP_URL, default http://localhost:3235). HTTP responses are fixtures.
// Covers: one network control, in the header, at 1440 and 390; it changes the network, keeps network and lang in the
// address and in every shell link, and mainnet reads differently (data-mainnet, visible Mainnet label, neutral border).
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { expect } from 'playwright/test';
import { Keypair } from '@stellar/stellar-sdk/base';

const origin = process.env.VESPI_APP_URL ?? 'http://localhost:3235';
const browser = await chromium.launch({ executablePath: process.env.VESPI_CHROMIUM });
const person = { account: Keypair.random().publicKey(), displayName: 'Participante' };
const json = (route, data, status = 200) => route.fulfill({ json: data, status });

async function newPage(width, signedIn, mainnetAllowed = true) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, locale: 'es-CL', isMobile: width < 500, hasTouch: width < 500 });
  if (signedIn) await context.addInitScript(identity => localStorage.setItem('vespi-contributions:identity:v1', JSON.stringify(identity)), person);
  await context.route('**/api/contributions/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/voice')) return json(route, { voice: false });
    if (path.endsWith('/network')) return json(route, { mainnet: mainnetAllowed });
    if (path.includes('/profiles/')) return json(route, person);
    if (path.includes('/activity/')) return json(route, { cursor: '0', entries: [] });
    if (path.endsWith('/encounters')) return json(route, { ok: true, cursor: '0', entries: [] });
    return json(route, {}, 404);
  });
  return context.newPage();
}

async function oneControl(page, where) {
  const controls = page.locator('.mobile-network');
  await expect(controls, where + ': exactly one network control').toHaveCount(1);
  await expect(controls.first(), where + ': the control is visible').toBeVisible();
  assert.equal(await controls.first().evaluate(node => !!node.closest('header')), true, where + ': the control lives in the header');
  return controls.first();
}

async function linksKeep(page, lang, network, where) {
  const hrefs = await page.locator('a[href^="/app"]').evaluateAll(links => links.map(link => link.getAttribute('href')));
  for (const href of hrefs) {
    const url = new URL(href, origin);
    if (url.pathname.startsWith('/app/perfil/')) continue; // profile links carry lang only when English, as before
    assert.equal(url.searchParams.get('network'), network === 'mainnet' ? 'mainnet' : null, href + ' keeps network on ' + where);
    if (url.searchParams.has('lang')) assert.equal(url.searchParams.get('lang'), lang, href + ' keeps lang on ' + where);
  }
}

async function switchTo(page, next) {
  const control = page.locator('.mobile-network');
  await control.getByRole('button', { name: /cambiar red$/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Red de Stellar' });
  await sheet.getByRole('radio', { name: next === 'mainnet' ? /^Mainnet/ : /^Testnet/ }).check();
  await expect(sheet.getByRole('status')).toContainText(next === 'mainnet' ? 'Lo que firmes en Mainnet queda público y permanente' : 'Vuelves a testnet');
  await sheet.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(sheet).toBeHidden();
}

async function mainnetLooksDifferent(page, where) {
  const control = page.locator('.mobile-network');
  await expect(control, where).toHaveAttribute('data-mainnet');
  await expect(control.locator('.mobile-network-label'), where + ': visible network name').toHaveText('Mainnet');
  const label = await control.locator('.mobile-network-label').boundingBox();
  assert.ok(label && label.width > 20 && label.height > 10, where + ': Mainnet is visibly legible');
  await expect(control.locator('.mobile-network-real')).toHaveCount(0);
  const border = await control.locator('.mobile-network-chip').evaluate(node => getComputedStyle(node).borderTopColor);
  const error = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--error)';
    document.body.append(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  });
  assert.notEqual(border, error, where + ': network identity is not an error');
}

try {
  for (const width of [1440, 390]) {
    // Before signing in: the control changes the network in place and keeps lang.
    const anon = await newPage(width, false);
    await anon.goto(origin + '/app?lang=es', { waitUntil: 'networkidle' });
    const control = await oneControl(anon, width + ' ingreso testnet');
    await expect(control).not.toHaveAttribute('data-mainnet');
    await control.getByRole('button').click();
    const picker = anon.getByRole('dialog');
    await picker.getByRole('radio', { name: /^Mainnet/ }).check();
    await anon.mouse.click(2, 2);
    await expect(picker).toBeHidden();
    await expect(control.locator('.mobile-network-label')).toHaveText('Testnet');
    await switchTo(anon, 'mainnet');
    await expect.poll(() => new URL(anon.url()).searchParams.get('network')).toBe('mainnet');
    assert.equal(new URL(anon.url()).searchParams.get('lang'), 'es');
    await oneControl(anon, width + ' ingreso mainnet');
    await mainnetLooksDifferent(anon, width + ' ingreso mainnet');
    await switchTo(anon, 'testnet');
    await expect.poll(() => new URL(anon.url()).searchParams.get('network')).toBe(null);
    await expect(anon.locator('.mobile-network')).not.toHaveAttribute('data-mainnet');
    await anon.context().close();

    // Signed in: one control on Inicio and Mis aportes; switching keeps network and lang in every shell link.
    const page = await newPage(width, true);
    for (const path of ['/app?lang=es', '/app?vista=aportes&lang=es']) {
      await page.goto(origin + path, { waitUntil: 'networkidle' });
      await page.locator('.v-app nav a').first().waitFor({ state: 'attached' });
      await oneControl(page, width + ' ' + path);
      await switchTo(page, 'mainnet');
      await expect.poll(() => new URL(page.url()).searchParams.get('network')).toBe('mainnet');
      assert.equal(new URL(page.url()).searchParams.get('lang'), 'es');
      await mainnetLooksDifferent(page, width + ' ' + path);
      await linksKeep(page, 'es', 'mainnet', width + ' ' + path + ' on mainnet');
      await switchTo(page, 'testnet');
      await expect.poll(() => new URL(page.url()).searchParams.get('network')).toBe(null);
      await linksKeep(page, 'es', 'testnet', width + ' ' + path + ' back on testnet');
    }
    await page.context().close();

    // An account without mainnet access sees the same control; it explains instead of offering a switch.
    const closed = await newPage(width, true, false);
    await closed.goto(origin + '/app?lang=es', { waitUntil: 'networkidle' });
    const locked = await oneControl(closed, width + ' no mainnet access');
    await expect(locked.getByRole('button', { name: /cambiar red$/ })).toHaveCount(0);
    await locked.getByRole('button', { name: 'Testnet, red actual' }).click();
    await expect(locked.getByRole('note')).toHaveText('Mainnet todavía no está habilitado para tu cuenta.');
    // The explanation always sits inside the screen (at 390 it used to hang off the left edge).
    const note = await locked.getByRole('note').boundingBox();
    assert.ok(note && note.x >= 0 && note.x + note.width <= width, width + ': the network note fits the screen');
    await closed.context().close();
  }
  // The public profile header keeps brand, network, language, theme and menu on one row at 390.
  {
    const page = await newPage(390, false);
    await page.goto(origin + '/app/perfil/nadie?lang=es', { waitUntil: 'networkidle' });
    const tops = await page.locator('header.mobile-top > *').evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)));
    assert.ok(Math.max(...tops) - Math.min(...tops) <= 12, 'public profile header on one row: ' + tops);
    await page.context().close();
  }
  console.log('network control: one header control at 1440 and 390, switches, keeps network and lang, mainnet distinct');
} finally {
  await browser.close();
}
