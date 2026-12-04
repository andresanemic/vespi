import { chooseLanguage } from './fixtures/choose-language.mjs';
// Run against the built app with --import ./src/lib/contributions/test-imports.mjs.
// The Kit module receives replies from a local bridge double with disposable keys.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium, expect } from '@playwright/test';
import { Account, Keypair, Memo, Networks, Operation, Transaction, TransactionBuilder } from '@stellar/stellar-sdk/base';
import { canonicalBytes } from '../src/lib/contributions/kernel/contributions.js';
import { verifyAssignment } from '../src/lib/contributions/contribution-assignment.ts';
import { profileMessage } from '../src/lib/contributions/profile-authorization.ts';
import { verifyAuthorization } from '../src/lib/contributions/message-authorization.ts';
import { buildOnboardingTx } from '../src/lib/contributions/stellar-server.ts';

const origin = process.env.VESPI_APP_URL ?? 'http://localhost:3320';
const captures = process.env.VESPI_WALLET_CAPTURES;
const lobstrCaptures = process.env.VESPI_LOBSTR_CAPTURES;
const browser = await chromium.launch({ executablePath: process.env.VESPI_CHROMIUM, args: [
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
] });
const sponsor = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 30));
const channel = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 31));
const hash = value => createHash('sha256').update(value).digest();
const button = (page, name) => page.getByRole('button', { name, exact: true });
const go = (page, path) => page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded' });
const json = (route, data, status = 200) => route.fulfill({ json: data, status, headers: { 'Access-Control-Allow-Origin': '*' } });
const unloadWarns = page => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })));
const networks = {
  testnet: { passphrase: Networks.TESTNET, horizon: 'https://horizon-testnet.stellar.org' },
  mainnet: { passphrase: Networks.PUBLIC, horizon: 'https://horizon.stellar.org' },
};

function chainFixture(network, { raw = false } = {}) {
  const records = new Map();
  const heads = new Map();
  const transactions = new Map();
  const names = { testnet: new Map(), mainnet: new Map() };
  const active = new Set();
  const allowed = new Set();
  const authorities = new Map();
  const onboards = [];
  const signed = [];
  const controls = {};
  const { passphrase, horizon } = networks[network];
  const otherPhrase = networks[network === 'mainnet' ? 'testnet' : 'mainnet'].passphrase;
  function verify(xdr, actor) {
    const tx = new Transaction(xdr, passphrase);
    const key = Keypair.fromPublicKey(actor);
    assert.equal(tx.signatures.length, 1);
    assert.ok(key.verify(tx.hash(), tx.signatures[0].signature()));
    assert.ok(!key.verify(new Transaction(xdr, otherPhrase).hash(), tx.signatures[0].signature()));
    return tx;
  }
  async function intercept(route, passkey) {
    const url = new URL(route.request().url());
    if (url.origin === horizon) {
      const [, area, id] = url.pathname.split('/');
      if (area === 'accounts') {
        if (!active.has(id)) return json(route, {}, 404);
        const authority = authorities.get(id);
        if (authority === 'unavailable') return json(route, {}, 503);
        const [weight, threshold] = authority ?? [1, 1];
        return json(route, { sequence: '123', thresholds: { low_threshold: threshold, med_threshold: 4 },
          signers: [{ key: id, type: 'ed25519_public_key', weight }, { key: channel.publicKey(), type: 'ed25519_public_key', weight: 4 }] });
      }
      assert.equal(area, 'transactions');
      const record = transactions.get(id);
      assert.ok(record);
      return json(route, record);
    }
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith('/api/contributions/')) return route.continue();
    const [, , , area, id] = url.pathname.split('/');
    const selected = url.searchParams.get('network') ?? 'testnet';
    const body = route.request().postDataJSON();
    if (area === 'network') return json(route, { mainnet: allowed.has(url.searchParams.get('account')) });
    if (area === 'voice') return json(route, { voice: false });
    if (area === 'profiles') {
      if (id) return names[selected].has(id) ? json(route, { account: id, displayName: names[selected].get(id) }) : json(route, {}, 404);
      const { account, displayName, expiresAt, signature, scheme } = body;
      assert.equal(selected, network);
      assert.equal(scheme, 'sep53');
      assert.ok(active.has(account));
      assert.ok(verifyAuthorization(account, profileMessage(account, displayName, expiresAt, network), signature, scheme));
      names[selected].set(account, displayName);
      return json(route, { ok: true });
    }
    if (area === 'account') {
      if (passkey && body.action === 'prepare') {
        assert.equal(selected, 'testnet');
        passkey.account = body.publicKey;
        names.testnet.set(body.publicKey, passkey.name);
        active.add(body.publicKey);
        allowed.add(body.publicKey);
        return json(route, { ok: false, reason: 'already-onboarded' }, 409);
      }
      assert.equal(selected, network);
      if (body.action === 'prepare') {
        assert.ok(!active.has(body.publicKey));
        assert.ok(network === 'testnet' || allowed.has(body.publicKey));
        const tx = buildOnboardingTx({ channel: new Account(channel.publicKey(), '0'), sponsor: sponsor.publicKey(),
          newAccount: body.publicKey, baseFee: '100', timeoutSeconds: 90 }, network);
        onboards.push({ account: body.publicKey, hash: tx.hash().toString('hex') });
        return json(route, { ok: true, xdr: tx.toXDR(), token: body.publicKey });
      }
      assert.equal(body.wallet, true);
      const tx = verify(body.xdr, body.token);
      assert.equal(tx.hash().toString('hex'), onboards.at(-1).hash);
      active.add(body.token);
      return json(route, { ok: true });
    }
    if (area === 'activity' || area === 'encounters') return json(route, { ok: true, cursor: '0', entries: [] });
    assert.equal(selected, network);
    if (area === 'chains') return json(route, { request: id, head: heads.get(id) });
    assert.equal(area, 'receipts');
    if (id === 'prepare') {
      const bytes = canonicalBytes(body);
      return json(route, { ok: true, bytes, digest: hash(bytes).toString('hex') });
    }
    if (id === 'anchor') {
      const { bytes, xdr, assignment } = body;
      const draft = JSON.parse(bytes);
      const { actor, kind, chain, prev, subject } = draft;
      const digest = hash(bytes).toString('hex');
      const tx = verify(xdr, actor);
      assert.equal(tx.source, actor);
      assert.equal(tx.memo.value.toString('hex'), digest);
      assert.equal(tx.operations[0].type, 'bumpSequence');
      if (chain) {
        assert.equal(prev, heads.get(chain));
        const requester = records.get(chain).draft.actor;
        if (kind === 'CONTRIBUTE') {
          assert.notEqual(actor, requester);
          if (assignment) {
            assert.match(assignment, raw ? /^[a-f0-9]{128}$/ : /^sep53:/);
            assert.ok(verifyAssignment(requester, chain, actor, assignment, network));
          }
        } else {
          assert.equal(kind, 'ACCEPT');
          assert.equal(actor, requester);
          assert.equal(subject, prev);
        }
      }
      const result = await controls.anchor?.(kind);
      if (result === false) return json(route, { ok: false, reason: 'anchor-pending' }, 409);
      if (typeof result === 'string') return json(route, { ok: false, reason: result }, 400);
      const outer = TransactionBuilder.buildFeeBumpTransaction(sponsor, '100', tx, passphrase);
      outer.sign(sponsor);
      const index = { digest, txHash: outer.hash().toString('hex'), ledger: 123, rehearsal: network === 'testnet' };
      transactions.set(index.txHash, { successful: true, hash: index.txHash, ledger: index.ledger, envelope_xdr: outer.toXDR() });
      records.set(digest, { draft, bytes, index });
      heads.set(chain ?? digest, digest);
      signed.push({ actor, kind });
      return json(route, { ok: true, index });
    }
    const record = records.get(id);
    return url.searchParams.get('format') === 'index' ? json(route, record.index) :
      route.fulfill({ body: record.bytes, contentType: 'application/json' });
  }
  return { active, allowed, authorities, controls, names, onboards, signed, intercept, passphrase, otherPhrase };
}

function walletDouble(fixture, seed) {
  const key = Keypair.fromRawEd25519Seed(Buffer.alloc(32, seed));
  const account = key.publicKey();
  const wallet = { account, mode: '', calls: [], messages: [] };
  wallet.reply = request => {
    const { type, networkPassphrase, blob, transactionXdr } = request;
    wallet.calls.push(type);
    if (type === 'REQUEST_ACCESS') return { publicKey: account };
    if (type === 'REQUEST_ALLOWED_STATUS') return { isAllowed: true };
    if (type === 'REQUEST_NETWORK_DETAILS') return { networkDetails: {
      networkPassphrase: wallet.mode === 'network' ? fixture.otherPhrase : fixture.passphrase,
    } };
    if (type === 'REQUEST_PUBLIC_KEY') {
      if (wallet.mode === 'locked') return { apiError: { code: -3, message: 'Wallet is locked' } };
      return { publicKey: wallet.mode === 'account' ? channel.publicKey() : account };
    }
    assert.equal(networkPassphrase, fixture.passphrase);
    if (wallet.mode === 'reject') return { apiError: { code: 4001, message: 'User rejected' } };
    if (type === 'SUBMIT_BLOB') {
      assert.equal(request.accountToSign, account);
      if (wallet.mode === 'unsupported') return { apiError: { code: -3, message: 'Operation not supported' } };
      wallet.messages.push(blob);
      const digest = hash(Buffer.concat([Buffer.from('Stellar Signed Message:\n'), Buffer.from(blob)]));
      return { signedBlob: key.sign(digest).toString('base64'), signerAddress: account };
    }
    assert.equal(type, 'SUBMIT_TRANSACTION');
    const phrase = wallet.mode === 'ignore' ? fixture.otherPhrase : fixture.passphrase;
    let tx = new Transaction(transactionXdr, phrase);
    if (wallet.mode === 'changed') {
      tx = new TransactionBuilder(new Account(tx.source, (BigInt(tx.sequence) - 1n).toString()), {
        fee: tx.fee, networkPassphrase: phrase, timebounds: tx.timeBounds,
      }).addOperation(Operation.bumpSequence({ bumpTo: '0' })).addMemo(Memo.hash('f'.repeat(64))).build();
    }
    tx.sign(key);
    return { signedTransaction: tx.toXDR(), signerAddress: account };
  };
  return wallet;
}

function lobstrDouble(seed) {
  const key = Keypair.fromRawEd25519Seed(Buffer.alloc(32, seed));
  const wallet = { account: key.publicKey(), lobstr: true, mode: '', calls: [] };
  wallet.reply = request => {
    wallet.calls.push(request);
    if (request.type === 'REQUEST_CONNECTION_STATUS') return { isConnected: true };
    if (request.type === 'REQUEST_ACCESS') return wallet.mode === 'connect-silent'
      ? undefined : { publicKey: wallet.account, walletRef: 'fixture-' + seed };
    assert.equal(request.type, 'SIGN');
    assert.equal(request.signType, 'transaction');
    assert.equal(request.walletRef, 'fixture-' + seed);
    assert.equal(request.network, undefined);
    if (wallet.mode === 'reject') return { error: 'User declined access' };
    if (wallet.mode === 'silent') return undefined;
    const phrase = wallet.mode === 'network' ? Networks.TESTNET : Networks.PUBLIC;
    let tx = new Transaction(request.dataToSign, phrase);
    if (wallet.mode === 'changed') {
      tx = new TransactionBuilder(new Account(tx.source, tx.sequence), { fee: '100', networkPassphrase: phrase })
        .addOperation(Operation.bumpSequence({ bumpTo: '0' })).setTimeout(120).build();
    }
    tx.sign(wallet.mode === 'account' ? channel : key);
    return { signedData: tx.toXDR() };
  };
  return wallet;
}

async function phone(fixture, { theme, wallet, passkey, ios = false, userAgent, tablet, embedded }) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', colorScheme: theme, serviceWorkers: 'block',
    userAgent: ios ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' : userAgent });
  if (wallet) await context.exposeBinding('vespiWalletDouble', (_, request) => wallet.reply(request));
  await context.addInitScript(({ theme, bridge, tablet, embedded }) => {
    localStorage.setItem('vespi-theme', theme);
    localStorage.setItem('vespi-lang', 'es');
    if (tablet) {
      Object.defineProperty(navigator, 'platform', { value: 'MacIntel' });
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 5 });
    }
    if (embedded) window.stellar = { provider: embedded, platform: 'mobile' };
    Object.defineProperty(navigator, 'share', { value: async ({ url }) => { window.sharedFixtureUrl = url; } });
    if (!bridge) return;
    if (bridge === 'FREIGHTER') window.freighter = true;
    window.addEventListener('message', async event => {
      if (event.source !== window || event.data?.source !== bridge + '_EXTERNAL_MSG_REQUEST') return;
      const response = await window.vespiWalletDouble(event.data);
      if (response) window.postMessage({ ...response, source: bridge + '_EXTERNAL_MSG_RESPONSE', messagedId: event.data.messageId }, location.origin);
    });
  }, { theme, bridge: wallet ? wallet.lobstr ? 'LOBSTR' : 'FREIGHTER' : null, tablet, embedded });
  await context.route('**/*', route => fixture.intercept(route, passkey));
  const page = await context.newPage();
  page.setDefaultTimeout(12_000);
  if (passkey) {
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');
    await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', ctap2Version: 'ctap2_1',
      transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true,
      automaticPresenceSimulation: true, hasPrf: true } });
  }
  return { page, context };
}

async function audit(page, theme, label, controls, destination = captures) {
  assert.equal(await page.evaluate(() => document.scrollingElement.scrollWidth), 390);
  for (const control of controls) {
    const bounds = await button(page, control).boundingBox();
    assert.ok(bounds && bounds.width >= 44 && bounds.height >= 44, control);
  }
  const { violations } = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(violations.map(({ id, nodes }) => [id, nodes.map(node => node.target)]), []);
  if (destination) await page.screenshot({ path: join(destination, label + '-' + theme + '.png'), fullPage: true });
}

async function share(page, label) {
  await button(page, label).click();
  return page.evaluate(() => window.sharedFixtureUrl);
}

async function createPasskey(page, name) {
  await go(page, '/app?vista=aportes&lang=es');
  await button(page, 'Crear cuenta con passkey').click();
  await page.getByLabel('Nombre para tu passkey').fill(name);
  await button(page, 'Crear cuenta con passkey').click();
  // Rediseño week 4: the shell shows «Mis aportes»; the signed-in name lives in Mi perfil.
  await expect(page.getByRole('heading', { name: 'Mis aportes', level: 1 })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('vespi-contributions:identity:v1'))?.displayName)).toBe(name);
}

async function run(network, mixed, theme, open = false) {
  const fixture = chainFixture(network);
  const requester = walletDouble(fixture, 32);
  const deliverer = mixed ? undefined : walletDouble(fixture, 33);
  const passkey = mixed ? { name: 'Inés · passkey' } : undefined;
  const savedPasskey = mixed ? { name: 'Ada · passkey' } : undefined;
  const { page: a, context: contextA } = await phone(fixture, { theme, wallet: requester, passkey: savedPasskey });
  const { page: b, context: contextB } = await phone(fixture, { theme, wallet: deliverer, passkey });
  const entry = '/app?vista=aportes&accion=pedir&lang=es' + (network === 'mainnet' ? '&network=mainnet' : '');
  const capture = !mixed;
  const requestText = 'Necesito ayuda para revisar el plano del patio.';
  const deliveryText = 'Revisé el plano y dejé las medidas anotadas.';
  try {
    if (passkey) {
      await createPasskey(b, passkey.name);
      await createPasskey(a, savedPasskey.name);
    }
    const previousIdentity = savedPasskey ? await a.evaluate(() => localStorage.getItem('vespi-contributions:identity:v1')) : null;
    const recipient = deliverer?.account ?? passkey.account;
    fixture.allowed.add(recipient);
    fixture.active.add(requester.account);
    if (deliverer) fixture.names[network].set(recipient, 'Inés del patio');
    await go(a, entry);
    if (savedPasskey) {
      await a.locator('#statement').fill('Borrador con passkey');
      await a.locator('.v-metodo-firma > summary').click();
    }
    else await expect(a.getByText('Crear o usar mi passkey', { exact: true })).toBeVisible();
    assert.deepEqual(requester.calls, []);
    if (capture) await audit(a, theme, '01-entrada', ['Entrar con passkey', 'Conectar mi billetera']);
    if (network === 'mainnet') {
      await button(a, 'Conectar mi billetera').click();
      await expect(a.getByRole('main').getByRole('alert')).toContainText('no está habilitada');
      assert.deepEqual(fixture.onboards, []);
    }
    fixture.allowed.add(requester.account);
    await button(a, 'Conectar mi billetera').click();
    await a.getByRole('textbox', { name: 'Nombre visible', exact: true }).fill('Ana del patio');
    await a.getByRole('checkbox').check();
    const review = a.locator('.mobile-wallet-review code');
    if (capture) await audit(a, theme, '02-conectar', ['Publicar nombre y continuar', 'Salir de la billetera']);
    if (capture) {
      await a.clock.install();
      await a.clock.fastForward(121_000);
      await button(a, 'Publicar nombre y continuar').click();
      await expect(a.getByRole('main').getByRole('alert')).toContainText('El texto de firma venció');
      assert.deepEqual(requester.messages, []);
      if (lobstrCaptures) await audit(a, theme, '10-perfil-vencido', ['Publicar nombre y continuar', 'Salir de la billetera'], lobstrCaptures);
    }
    const profile = await review.textContent();
    await button(a, 'Publicar nombre y continuar').click();
    await expect(a.getByRole('heading', { name: '¿Qué aporte necesitas?' })).toBeVisible();
    assert.equal(requester.messages.at(-1), profile);
    assert.deepEqual(fixture.onboards, []);
    await expect(a.getByText('Por ahora, la voz usa passkey.')).toBeVisible();
    await expect(a.locator('#statement')).toHaveValue('');
    await a.locator('#statement').fill(requestText);
    await button(a, 'Revisar solicitud').click();
    await expect(a.locator('blockquote')).toContainText(requestText);
    fixture.active.delete(requester.account);
    await button(a, 'Firmar').click();
    await expect(a.getByRole('main').getByRole('alert')).toContainText('La cuenta ya no existe');
    assert.deepEqual(fixture.onboards, []);
    fixture.active.add(requester.account);
    if (capture) for (const [mode, message] of [
      ['reject', 'Rechazaste la solicitud'], ['account', 'otra cuenta activa'], ['network', 'La red de Varial no coincide'],
      ['locked', 'Desbloquea Varial'], ['changed', 'Varial cambió la transacción'], ['ignore', 'La firma de Varial no coincide'],
    ]) {
      requester.mode = mode;
      await button(a, 'Firmar').click();
      await expect(a.getByRole('main').getByRole('alert')).toContainText(message);
      assert.deepEqual(fixture.signed, []);
      if (mode === 'reject') await audit(a, theme, '04-error', ['Firmar', 'Salir de la billetera']);
    }
    requester.mode = '';
    await button(a, 'Firmar').click();
    if (open) {
      const invitation = await share(a, 'Compartir solicitud');
      assert.equal(new URLSearchParams(new URL(invitation).hash.slice(1)).get('assignment'), null);
      await go(b, invitation);
    } else {
      if (network === 'testnet') await button(a, 'Invita a quien entrega').click();
      for (const selector of ['.v-invite-person', '.v-invite-account']) {
        const details = a.locator(selector);
        if (!(await details.evaluate(element => element.open))) await details.locator(':scope > summary').click();
      }
      await a.getByLabel('Cuenta de quien entrega (G…)').fill(recipient);
      await button(a, 'Comprobar cuenta').click();
      const assignmentReview = a.locator('.v-invite-person .mobile-wallet-review code');
      await expect(assignmentReview).toContainText(recipient);
      const assignment = await assignmentReview.textContent();
      assert.ok(assignment.includes(recipient));
      if (capture) await audit(a, theme, '03-revisar-y-firmar', ['Firmar autorización de entrega', 'Salir de la billetera']);
      requester.mode = 'unsupported';
      await button(a, 'Firmar autorización de entrega').click();
      await expect(a.getByRole('main').getByRole('alert')).toContainText('no admite firmar mensajes');
      requester.mode = '';
      await button(a, 'Firmar autorización de entrega').click();
      const invitation = await share(a, 'Invitar a entregar');
      assert.equal(requester.messages.at(-1), assignment);
      assert.match(new URLSearchParams(new URL(invitation).hash.slice(1)).get('assignment'), /^sep53:/);
      await go(b, invitation);
    }
    if (passkey)await b.locator('.v-metodo-firma > summary').click();
    if (network === 'testnet') {
      await expect(button(b, 'Conectar LOBSTR')).toHaveCount(0);
      // The delivery is where LOBSTR would sign on mainnet, so testnet says so here.
      await expect(b.getByText('LOBSTR está disponible solo en mainnet.', { exact: true })).toBeVisible();
    }
    if (deliverer) {
      await button(b, 'Conectar mi billetera').click();
      await expect(b.getByText('Esta cuenta aún no existe', { exact: false })).toBeVisible();
      assert.deepEqual(fixture.onboards, []);
      await button(b, 'Activar mi cuenta').click();
      await expect(b.locator('.mobile-wallet-session')).toContainText('Inés del patio');
      await expect(b.getByRole('textbox', { name: 'Nombre visible', exact: true })).toHaveCount(0);
    }
    await b.getByLabel('Describe el aporte que entregas').fill(deliveryText);
    if (deliverer && network === 'testnet' && !mixed) {
      const signed = fixture.signed.length;
      await b.reload({ waitUntil: 'domcontentloaded' });
      await button(b, 'Conectar mi billetera').click();
      await expect(b.getByLabel('Describe el aporte que entregas')).toHaveValue(deliveryText);
      assert.equal(fixture.signed.length, signed);
      assert.equal(await b.evaluate(() => Object.keys(localStorage).some(key => key.startsWith('vespi-contributions:chain-attempt:'))), false);
    }
    await button(b, 'Continuar').click();
    if (network === 'testnet' && !mixed) {
      assert.equal(await unloadWarns(b), false);
      let finish;
      fixture.controls.anchor = () => new Promise(resolve => { finish = resolve; });
      await button(b, 'Firmar entrega').click();
      await expect.poll(() => Boolean(finish)).toBe(true);
      assert.equal(await unloadWarns(b), true);
      finish('wallet-multisig');
      await expect(b.getByRole('main').getByRole('alert')).toContainText('La cuenta de quien pidió el aporte necesita otras firmas.');
      await expect.poll(() => unloadWarns(b)).toBe(false);
      fixture.controls.anchor = undefined;
      await button(b, 'Reintentar').click();
    } else await button(b, 'Firmar entrega').click();
    const delivered = await share(b, 'Compartir enlace para revisión');
    await go(a, delivered);
    if (savedPasskey) {
      const readOnly = a.locator('.v-contribution-readonly');
      await expect(readOnly).toBeVisible();
      await expect(button(a, 'Firmar aceptación')).toHaveCount(0);
      assert.deepEqual(fixture.signed.map(({ kind }) => kind), ['REQUEST', 'CONTRIBUTE']);
      await readOnly.locator('.v-metodo-firma > summary').click();
      await expect(button(a, 'Conectar mi billetera')).toBeVisible();
    }
    await button(a, 'Conectar mi billetera').click();
    await expect(a.locator('.mobile-wallet-session')).toContainText('Ana del patio');
    // Rediseño week 4: the network is said once, by the header control; the wallet bar names the wallet.
    await expect(a.locator('header .mobile-network-label')).toHaveText(network === 'mainnet' ? 'Mainnet' : 'Testnet');
    await button(a, 'Firmar aceptación').click();
    await expect(a.getByRole('heading', { name: 'Aporte aceptado' })).toBeVisible();
    assert.deepEqual(fixture.signed, [
      { actor: requester.account, kind: 'REQUEST' }, { actor: recipient, kind: 'CONTRIBUTE' }, { actor: requester.account, kind: 'ACCEPT' },
    ]);
    assert.deepEqual(fixture.onboards.map(({ account }) => account), deliverer ? [recipient] : []);
    // Rediseño week 4: «Mis aportes» is both the back link and a shell section; both lead to the same list.
    await a.getByRole('link', { name: 'Mis aportes', exact: true }).first().click();
    await expect(a.getByText('Por ahora, los registros y la voz usan passkey.')).toBeVisible();
    if (savedPasskey) {
      // The shell no longer links the registration wizard; its old address still opens it.
      await expect(a.getByRole('button', { name: 'Registrar un aporte', exact: true })).toHaveCount(0);
      // A wallet session lives only in the open page, so the old address is checked in its own tab.
      const old = await contextA.newPage();
      await go(old, '/app?vista=registro&lang=es' + (network === 'mainnet' ? '&network=mainnet' : ''));
      await expect(old.locator('#meridian-reference[data-ready="true"]')).toBeVisible();
      await old.close();
      const signOut = await button(a, 'Salir de la billetera').boundingBox();
      assert.ok(signOut && signOut.width >= 44 && signOut.height >= 44);
    }
    await button(a, 'Salir de la billetera').click();
    await expect(a.getByText('Por ahora, los registros y la voz usan passkey.')).toHaveCount(0);
    const storage = await a.evaluate(() => ({ ...localStorage }));
    assert.ok(!JSON.stringify(storage).includes(requester.account));
    assert.equal(storage['vespi-contributions:identity:v1'] ?? null, previousIdentity);
    console.log(network + ' · ' + (mixed ? 'wallet → passkey → wallet' : 'wallet → wallet → wallet') + ' · chain and account setup passed');
  } finally {
    await Promise.all([contextA.close(), contextB.close()]);
  }
}

async function runLobstr(theme) {
  const fixture = chainFixture('mainnet');
  const requester = walletDouble(fixture, 32);
  const deliverer = lobstrDouble(33);
  const acceptor = lobstrDouble(32);
  const savedPasskey = { name: 'Ada · passkey' };
  const { page: a, context: contextA } = await phone(fixture, { theme, wallet: requester });
  const { page: b, context: contextB } = await phone(fixture, { theme, wallet: deliverer });
  const { page: c, context: contextC } = await phone(fixture, { theme, wallet: acceptor, passkey: savedPasskey });
  const { page: absent, context: contextAbsent } = await phone(fixture, { theme });
  const { page: ios, context: contextIOS } = await phone(fixture, { theme, ios: true });
  const entry = '/app?vista=aportes&accion=pedir&lang=es&network=mainnet';
  const connect = 'Conectar LOBSTR';
  const sign = 'Firmar entrega';
  const auditLobstr = (page, label, controls) => audit(page, theme, label, controls, lobstrCaptures ?? null);
  for (const account of [requester.account, deliverer.account]) {
    fixture.allowed.add(account);
    fixture.active.add(account);
  }
  fixture.names.mainnet.set(requester.account, 'Ana del patio');
  if (theme === 'light') fixture.names.mainnet.set(deliverer.account, 'Inés del patio');
  try {
    await go(a, entry);
    // Rediseño week 4: on a request LOBSTR can't sign, so its note is not shown either.
    await expect(a.getByText('Para firmar mensajes, usa Varial', { exact: false })).toHaveCount(0);
    await expect(button(a, connect)).toHaveCount(0);
    await button(a, 'Conectar mi billetera').click();
    await a.locator('#statement').fill('Necesito ayuda para revisar el plano del patio.');
    await button(a, 'Revisar solicitud').click();
    await button(a, 'Firmar').click();
    for (const selector of ['.v-invite-person', '.v-invite-account']) {
      const details = a.locator(selector);
      if (!(await details.evaluate(element => element.open))) await details.locator(':scope > summary').click();
    }
    await a.getByLabel('Cuenta de quien entrega (G…)').fill(deliverer.account);
    await button(a, 'Comprobar cuenta').click();
    await button(a, 'Firmar autorización de entrega').click();
    const invitation = await share(a, 'Invitar a entregar');
    assert.equal(requester.messages.length, 1);

    await go(absent, invitation);
    await button(absent, connect).click();
    await expect(absent.getByRole('main').getByRole('alert')).toContainText('No encontramos la extensión de LOBSTR');
    await expect(button(absent, 'Entrar con passkey')).toBeEnabled();
    await go(ios, invitation);
    await expect(ios.getByText('Para usar una billetera, abre Vespi en un computador', { exact: false })).toBeVisible();
    await expect(button(ios, connect)).toHaveCount(0);
    await expect(button(ios, 'Conectar mi billetera')).toHaveCount(0);

    await go(b, invitation);
    await expect(button(b, connect)).toBeEnabled();
    assert.deepEqual(deliverer.calls, []);
    await auditLobstr(b, '01-entrada', ['Entrar con passkey', 'Conectar mi billetera', connect]);
    fixture.active.delete(deliverer.account);
    await button(b, connect).click();
    await expect(b.getByRole('main').getByRole('alert')).toContainText('requiere una cuenta que ya exista en Stellar mainnet');
    await expect(button(b, 'Entrar con passkey')).toBeEnabled();
    await expect(button(b, 'Activar mi cuenta')).toHaveCount(0);
    if (lobstrCaptures) await auditLobstr(b, '05-lobstr-cuenta', ['Entrar con passkey', connect]);
    fixture.active.add(deliverer.account);
    await button(b, connect).click();
    await expect(b.locator('.mobile-wallet-session')).toContainText('LOBSTR');
    await expect(b.locator('header .mobile-network-label')).toHaveText('Mainnet');
    await expect(b.getByRole('textbox', { name: 'Nombre visible', exact: true })).toHaveCount(0);
    await b.getByLabel('Describe el aporte que entregas').fill('Revisé el plano y dejé las medidas anotadas.');
    await auditLobstr(b, '02-conectar', ['Continuar', 'Salir de la billetera']);
    await button(b, 'Continuar').click();

    for (const [mode, message] of [['reject', 'Rechazaste la solicitud en LOBSTR'],
      ['network', 'LOBSTR firmó para otra red o cuenta'], ['account', 'LOBSTR firmó para otra red o cuenta'],
      ['changed', 'LOBSTR cambió la transacción']]) {
      deliverer.mode = mode;
      await button(b, sign).click();
      await expect(b.getByRole('main').getByRole('alert')).toContainText(message);
      assert.equal(fixture.signed.length, 1, mode);
    }
    deliverer.mode = 'silent';
    const calls = deliverer.calls.length;
    await b.clock.install();
    await button(b, sign).click();
    await expect.poll(() => deliverer.calls.length).toBe(calls + 1);
    const pending = deliverer.calls.at(-1);
    await expect(b.getByText('Revisa y aprueba la solicitud en la app de LOBSTR', { exact: false })).toBeVisible();
    await expect(button(b, 'Salir de la billetera')).toBeEnabled();
    await auditLobstr(b, '03-revisar-y-firmar', [sign, 'Salir de la billetera']);
    await b.clock.fastForward(60_001);
    await expect(b.getByRole('main').getByRole('alert')).toContainText('El teléfono no respondió a tiempo');
    await auditLobstr(b, '04-error', [sign, 'Salir de la billetera']);

    deliverer.mode = '';
    await b.evaluate(response => window.postMessage(response, location.origin), {
      ...deliverer.reply(pending), source: 'LOBSTR_EXTERNAL_MSG_RESPONSE', messagedId: pending.messageId,
    });
    await expect(b.getByRole('main').getByRole('alert')).toContainText('El teléfono no respondió a tiempo');
    await button(b, sign).click();
    const delivered = await share(b, 'Compartir enlace para revisión');
    assert.equal(fixture.signed.length, 2);
    await createPasskey(c, savedPasskey.name);
    const previousIdentity = await c.evaluate(() => localStorage.getItem('vespi-contributions:identity:v1'));
    await go(c, delivered);
    await c.locator('.v-metodo-firma > summary').click();
    await button(c, connect).click();
    await expect(c.locator('.mobile-wallet-session')).toContainText('Ana del patio');
    if (theme === 'light') {
      acceptor.mode = 'silent';
      await button(c, 'Firmar aceptación').click();
      await expect.poll(() => acceptor.calls.at(-1)?.type).toBe('SIGN');
      c.once('dialog', dialog => dialog.accept());
      await button(c, 'Salir de la billetera').click();
      await c.waitForURL('**/app?vista=aportes&lang=es&network=mainnet');
      assert.equal(fixture.signed.length, 2);
      assert.equal(await c.evaluate(() => sessionStorage.getItem('LOBSTR_WALLET_REF')), null);
      acceptor.mode = '';
      await go(c, delivered);
      await c.locator('.v-metodo-firma > summary').click();
      await button(c, connect).click();
    }
    await button(c, 'Firmar aceptación').click();
    await expect(c.getByRole('heading', { name: 'Aporte aceptado' })).toBeVisible();
    assert.deepEqual(fixture.signed, [
      { actor: requester.account, kind: 'REQUEST' }, { actor: deliverer.account, kind: 'CONTRIBUTE' }, { actor: requester.account, kind: 'ACCEPT' },
    ]);
    assert.deepEqual(fixture.onboards, []);
    await button(c, 'Salir de la billetera').click();
    await expect(c.locator('.mobile-wallet-session')).toHaveCount(0);
    assert.equal(await c.evaluate(() => sessionStorage.getItem('LOBSTR_WALLET_REF')), null);
    assert.equal(await c.evaluate(() => localStorage.getItem('vespi-contributions:identity:v1')), previousIdentity);
    console.log(`mainnet · Varial → LOBSTR → LOBSTR · ${theme} · extension errors, timeout, late reply and exit passed`);
  } finally {
    await Promise.all([contextA.close(), contextB.close(), contextC.close(), contextAbsent.close(), contextIOS.close()]);
  }
}

async function mobileAndAuthority(theme) {
  const fixture = chainFixture('testnet');
  const entry = '/app?vista=aportes&accion=pedir&lang=es';
  for (const [label, options] of [
    ['06-android', { userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 Mobile Chrome/140.0 Safari/537.36' }],
    ['07-ipad-escritorio', { tablet: true }], ['08-varial-interno', { embedded: 'varial' }],
    ['freighter-interno', { embedded: 'freighter' }], ['telefono', { userAgent: 'Mozilla/5.0 Mobile' }],
  ]) {
    const { page, context } = await phone(fixture, { theme, ...options });
    try {
      await go(page, entry);
      await expect(page.getByText('Para usar una billetera, abre Vespi en un computador', { exact: false })).toBeVisible();
      await expect(button(page, 'Conectar mi billetera')).toHaveCount(0);
      await expect(button(page, 'Conectar LOBSTR')).toHaveCount(0);
      if (lobstrCaptures && /^0/.test(label)) await audit(page, theme, label, ['Entrar con passkey'], lobstrCaptures);
    } finally { await context.close(); }
  }
  const wallet = walletDouble(fixture, 40);
  fixture.active.add(wallet.account);
  fixture.names.testnet.set(wallet.account, 'Ana del patio');
  const { page, context } = await phone(fixture, { theme, wallet });
  try {
    await go(page, entry);
    for (const authority of [[1, 2], [0, 0], 'unavailable']) {
      fixture.authorities.set(wallet.account, authority);
      await button(page, 'Conectar mi billetera').click();
      const message = authority === 'unavailable' ? 'No pudimos comprobar la cuenta en Stellar'
        : 'Esta cuenta necesita otras firmas. Usa otra cuenta o tu passkey.';
      await expect(page.getByRole('main').getByRole('alert')).toContainText(message);
      await expect(page.locator('.mobile-wallet-session')).toHaveCount(0);
      await expect(button(page, 'Entrar con passkey')).toBeEnabled();
      await expect(button(page, 'Activar mi cuenta')).toHaveCount(0);
      if (lobstrCaptures && Array.isArray(authority) && authority[0] === 1) {
        await audit(page, theme, '09-multifirma', ['Entrar con passkey', 'Conectar mi billetera'], lobstrCaptures);
      }
    }
    fixture.authorities.set(wallet.account, [2, 2]);
    await button(page, 'Conectar mi billetera').click();
    await expect(page.locator('.mobile-wallet-session')).toContainText('Ana del patio');
    await page.locator('#statement').fill('Este es el aporte de prueba.');
    await button(page, 'Continuar').click();
    fixture.authorities.set(wallet.account, [0, 0]);
    await button(page, 'Firmar').click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('Esta cuenta necesita otras firmas.');
    assert.equal(wallet.calls.filter(type => type === 'SUBMIT_TRANSACTION').length, 0);
    assert.deepEqual(fixture.signed, []);
  } finally { await context.close(); }
  console.log(theme + ' · Android, other phone, desktop iPad, embedded Varial, thresholds and unavailable Horizon passed');
}

async function rawToWallet() {
  const fixture = chainFixture('mainnet', { raw: true });
  const passkey = { name: 'Ada · passkey' };
  const bridge = lobstrDouble(41);
  const deliverer = lobstrDouble(42);
  fixture.active.add(deliverer.account);
  fixture.allowed.add(deliverer.account);
  fixture.names.mainnet.set(deliverer.account, 'Inés solo mainnet');
  const { page: a, context: contextA } = await phone(fixture, { theme: 'light', passkey, wallet: bridge });
  const { page: b, context: contextB } = await phone(fixture, { theme: 'light', wallet: deliverer });
  const connect = 'Conectar LOBSTR';
  try {
    await createPasskey(a, passkey.name);
    await go(a, '/app?vista=aportes&accion=pedir&network=mainnet&lang=es');
    await a.locator('#statement').fill('Solicitud cruda desde passkey.');
    await button(a, 'Revisar solicitud').click();
    await button(a, 'Firmar').click();
    for (const selector of ['.v-invite-person', '.v-invite-account']) {
      const details = a.locator(selector);
      if (!(await details.evaluate(element => element.open))) await details.locator(':scope > summary').click();
    }
    await a.getByLabel('Cuenta de quien entrega (G…)').fill(deliverer.account);
    await button(a, 'Comprobar cuenta').click();
    await expect(a.getByText('Inés solo mainnet', { exact: false }).first()).toBeVisible();
    await button(a, 'Firmar autorización de entrega').click();
    const invitation = await share(a, 'Invitar a entregar');
    assert.match(new URLSearchParams(new URL(invitation).hash.slice(1)).get('assignment'), /^[a-f0-9]{128}$/);
    await go(b, invitation);
    await button(b, connect).click();
    await expect(b.locator('.mobile-wallet-session')).toContainText('Inés solo mainnet');
    await b.getByLabel('Describe el aporte que entregas').fill('Entrega firmada con LOBSTR.');
    await button(b, 'Continuar').click();
    fixture.controls.anchor = async kind => kind !== 'CONTRIBUTE';
    await button(b, 'Firmar entrega').click();
    await expect(button(b, 'Reintentar')).toBeEnabled();
    assert.equal(await unloadWarns(b), false);
    fixture.controls.anchor = undefined;
    await button(b, 'Reintentar').click();
    const delivered = await share(b, 'Compartir enlace para revisión');
    await expect.poll(() => unloadWarns(b)).toBe(false);

    await go(a, delivered);
    const accept = button(a, 'Firmar aceptación');
    await expect(accept).toBeEnabled();
    bridge.mode = 'connect-silent';
    await a.locator('.v-metodo-firma > summary').click();
    await button(a, connect).click();
    await expect.poll(() => bridge.calls.at(-1)?.type).toBe('REQUEST_ACCESS');
    await expect(accept).toBeDisabled();
    await expect(button(a, 'Salir de la billetera')).toBeEnabled();
    assert.equal(await unloadWarns(a), false);
    await button(a, 'Salir de la billetera').click();
    await a.waitForURL('**/app?vista=aportes&lang=es&network=mainnet');
    await go(a, delivered);
    await a.locator('.v-metodo-firma > summary').click();

    let finish;
    fixture.controls.anchor = () => new Promise(resolve => { finish = resolve; });
    await accept.click();
    await expect.poll(() => Boolean(finish)).toBe(true);
    await expect(button(a, connect)).toBeDisabled();
    assert.equal(await unloadWarns(a), true);
    finish();
    await expect(a.getByRole('heading', { name: 'Aporte aceptado' })).toBeVisible();
    // Rediseño week 4: once accepted there is nothing left to sign, so the other signer is no longer offered.
    await expect(button(a, connect)).toHaveCount(0);
    await expect.poll(() => unloadWarns(a)).toBe(false);
    assert.deepEqual(fixture.signed.map(({ kind }) => kind), ['REQUEST', 'CONTRIBUTE', 'ACCEPT']);
  } finally { await Promise.all([contextA.close(), contextB.close()]); }
  console.log('mainnet · raw passkey request → LOBSTR delivery → passkey acceptance, busy in both directions and pending unload passed');
}

async function walletWithoutProfile() {
  const fixture = chainFixture('mainnet');
  const wallet = walletDouble(fixture, 43);
  fixture.active.add(wallet.account);
  fixture.allowed.add(wallet.account);
  const { page, context } = await phone(fixture, { theme: 'light', wallet });
  try {
    await go(page, '/app?vista=aportes&accion=pedir&network=mainnet&lang=es');
    await button(page, 'Conectar mi billetera').click();
    await expect(page.getByRole('heading', { name: 'Elige tu nombre visible' })).toBeVisible();
    await button(page, 'Continuar sin publicar un nombre').click();
    await page.locator('#statement').fill('Prueba técnica de firma con Varial.');
    await button(page, 'Revisar solicitud').click();
    await button(page, 'Firmar').click();
    await expect(page.getByRole('heading', { name: 'Solicitud registrada' })).toBeVisible();
    assert.deepEqual(fixture.signed, [{ actor: wallet.account, kind: 'REQUEST' }]);
    assert.equal(fixture.names.mainnet.has(wallet.account), false);
  } finally { await context.close(); }
  console.log('mainnet · Varial REQUEST without public profile passed');
}

try {
  if (captures) await mkdir(captures, { recursive: true });
  if (lobstrCaptures) await mkdir(lobstrCaptures, { recursive: true });
  await run('testnet', false, 'light');
  await run('mainnet', false, 'dark');
  await run('testnet', false, 'light', true);
  await run('testnet', true, 'light');
  await run('mainnet', true, 'dark');
  const ios = await phone(chainFixture('testnet'), { theme: 'light', ios: true });
  await go(ios.page, '/app?vista=aportes&accion=pedir&lang=es');
  await expect(ios.page.getByText('Para usar una billetera, abre Vespi en un computador', { exact: false })).toBeVisible();
  await expect(button(ios.page, 'Conectar mi billetera')).toHaveCount(0);
  await chooseLanguage(ios.page, 'en');
  await expect(ios.page.getByText('Create or use my passkey', { exact: true })).toBeVisible();
  await expect(ios.page.getByText('To use a wallet, open Vespi on a computer', { exact: false })).toBeVisible();
  const english = await phone(chainFixture('testnet'), { theme: 'dark' });
  await go(english.page, '/app?vista=aportes&accion=pedir&lang=en');
  await expect(button(english.page, 'Connect my wallet')).toBeVisible();
  await expect(english.page.getByText('Varial (formerly Freighter)', { exact: true })).toBeVisible();
  await expect(english.page.getByText('LOBSTR is available on mainnet only.', { exact: true })).toHaveCount(0);
  await expect(button(english.page, 'Connect LOBSTR')).toHaveCount(0);
  await runLobstr('light');
  await runLobstr('dark');
  await mobileAndAuthority('light');
  await mobileAndAuthority('dark');
  await rawToWallet();
  await walletWithoutProfile();
  console.log('iOS Safari UA, ES/EN, 44 px, axe, light and dark passed.');
} finally {
  await browser.close();
}
