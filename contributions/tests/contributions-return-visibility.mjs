import { chromium, expect } from 'playwright/test';
import { Keypair } from '@stellar/stellar-sdk/base';
import { chainFixture, fixtureAccounts } from './fixtures/contributions-chain.mjs';

const origin = process.env.VESPI_APP_URL ?? 'http://localhost:3453';
const browser = await chromium.launch({ executablePath: process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const outsider = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 34)).publicKey();
try {
  for (const network of ['testnet', 'mainnet']) {
    const fixture = chainFixture(network);
    const delivery = fixture.records.find(record => record.receipt.kind === 'CONTRIBUTE');
    const head = fixture.records.at(-1);
    for (const account of [fixtureAccounts.requester, delivery.receipt.actor, outsider, null]) {
      const context = await browser.newContext();
      if (account) await context.addInitScript(account => localStorage.setItem('vespi-contributions:identity:v1', JSON.stringify({ account, displayName: 'Cuenta ficticia' })), account);
      await context.route('**/api/contributions/**', route => {
        const url = new URL(route.request().url());
        if (url.pathname.includes('/chains/')) return route.fulfill({ json: { request: fixture.root, head: head.index.digest, kind: head.receipt.kind } });
        if (url.pathname.includes('/receipts/')) {
          const record = fixture.records.find(record => url.pathname.endsWith(record.index.digest));
          if (!record) return route.fulfill({ status: 404, json: {} });
          return url.searchParams.get('format') === 'index' ? route.fulfill({ json: record.index }) : route.fulfill({ body: record.bytes, contentType: 'application/json' });
        }
        if (url.pathname.endsWith('/network')) return route.fulfill({ json: { mainnet: true } });
        return route.fulfill({ json: { entries: [], cursor: '0' } });
      });
      await context.route('https://horizon*.stellar.org/**', route => {
        const record = fixture.records.find(record => new URL(route.request().url()).pathname.endsWith(record.index.txHash));
        return route.fulfill(record ? { json: record.horizon } : { status: 404, json: {} });
      });
      const page = await context.newPage();
      for (const record of [delivery, head]) {
        await page.goto(`${origin}/app?receipt=${record.index.digest}&network=${network}&lang=es`);
        await expect(page.getByRole('heading', { name: 'Aporte aceptado', exact: true })).toBeVisible();
        const action = page.getByRole('link', { name: 'Registrar el apoyo de vuelta', exact: true });
        if (account === delivery.receipt.actor) {
          await expect(action).toBeVisible();
          await expect(action).toHaveAttribute('href', `/app?back=${fixture.root}${network === 'mainnet' ? '&network=mainnet' : ''}`);
        } else await expect(action).toHaveCount(0);
      }
      await context.close();
    }
  }
  console.log('PASS: return action appears only for the original contributor; requester, third parties and signed-out readers cannot see it, on both networks.');
} finally { await browser.close(); }
