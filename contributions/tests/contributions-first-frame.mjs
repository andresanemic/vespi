import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { Keypair } from '@stellar/stellar-sdk/base';

// Freeze the first document before hydration: a returning visitor must not see sign-in UI.
const base = process.env.VESPI_APP_URL ?? 'http://localhost:3437';
const identity = { account: Keypair.random().publicKey(), displayName: 'Participante' };
const browser = await chromium.launch({ executablePath: process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
try {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 }, storageState: { cookies: [], origins: [{ origin: new URL(base).origin, localStorage: [{ name: 'vespi-contributions:identity:v1', value: JSON.stringify(identity) }] }] } });
  const page = await context.newPage();
  await page.goto(base + '/app?lang=es', { waitUntil: 'domcontentloaded' });
  assert.equal(await page.getByRole('button', { name: 'Entrar con passkey', exact: true }).isVisible(), false, 'The pre-hydration document must not flash sign-in for a remembered account');
  assert.equal(await page.locator('.v-ingreso,.v-acceso').count(), 0, 'Hydration does not use the sign-in layout');
  assert.equal(await page.getByRole('status').isVisible(), true, 'The first document must communicate a pending entry rather than be blank');
  await context.close();
  console.log('PASS: initial document shows pending entry without the wrong sign-in screen');
} finally {
  await browser.close();
}
