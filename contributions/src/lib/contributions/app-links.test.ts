import assert from 'node:assert/strict';
import test from 'node:test';
const { aporteHref, appHref, legacySection, sectionHref }: typeof import('./app-links') =
  await import(new URL('./app-links.ts', import.meta.url).href);

const digest = 'a'.repeat(64);
const mainnetEs = { lang: 'es', network: 'mainnet' } as const;
const testnetEn = { lang: 'en', network: 'testnet' } as const;

test('shell links always carry lang and keep a non-default network', () => {
  for (const section of ['inicio', 'aportes', 'perfil'] as const) {
    const url = new URL(sectionHref(section, mainnetEs), 'https://vespi.xyz');
    assert.equal(url.searchParams.get('lang'), 'es');
    assert.equal(url.searchParams.get('network'), 'mainnet');
    const plain = new URL(sectionHref(section, testnetEn), 'https://vespi.xyz');
    assert.equal(plain.searchParams.get('lang'), 'en');
    assert.equal(plain.searchParams.has('network'), false);
  }
  assert.equal(sectionHref('inicio', mainnetEs), '/app?lang=es&network=mainnet');
  assert.equal(appHref('/app/pedir', testnetEn), '/app/pedir?lang=en');
});

test('contribution links keep mutual, permission, hash, lang and network', () => {
  const href = aporteHref(digest, mainnetEs, { mutual: 'b'.repeat(64), permiso: 'entrega' }, 'assignment=x');
  assert.equal(href, '/app/aportes/' + digest + '?mutual=' + 'b'.repeat(64) + '&permiso=entrega&lang=es&network=mainnet#assignment=x');
  assert.equal(aporteHref(digest, testnetEn, { recibo: true }), '/app/aportes/' + digest + '?vista=recibo&lang=en');
  assert.throws(() => aporteHref('nope', testnetEn));
});

test('old section addresses still open their section at the same address', () => {
  assert.equal(legacySection({ vista: 'aportes', lang: 'es', network: 'mainnet' }), 'aportes');
  assert.equal(legacySection({ vista: 'encuentros' }), 'aportes');
  assert.equal(legacySection({ vista: 'aportes', filtro: 'esperando' }), 'aportes');
  assert.equal(legacySection({ vista: 'aportes', accion: 'pedir' }), undefined);
  assert.equal(legacySection({ vista: 'aportes', accion: 'recibi' }), undefined);
  assert.equal(legacySection({ vista: 'aportes', receipt: digest }), undefined);
  assert.equal(legacySection({ receipt: digest }), undefined);
});
