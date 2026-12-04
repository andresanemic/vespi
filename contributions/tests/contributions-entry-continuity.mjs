import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';
import { fixtureAccounts } from './fixtures/contributions-chain.mjs';
const origin=process.env.VESPI_APP_URL ?? 'http://localhost:3450';
const browser=await chromium.launch({executablePath:process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try {
 for(const lang of ['es','en']) for(const network of ['testnet','mainnet']) {
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await context.addInitScript(identity=>localStorage.setItem('vespi-contributions:identity:v1',JSON.stringify(identity)),{account:fixtureAccounts.requester,displayName:'Participante'});
  let release;
  const scripts=new Promise(resolve=>{release=resolve;});
  await context.route('**/_next/static/**/*.js',async route=>{await scripts;await route.continue();});
  await context.route('**/api/contributions/**',route=>{
   const path=new URL(route.request().url()).pathname;
   return route.fulfill({json:path.includes('/activity/')?{entries:[],cursor:'0'}:path.endsWith('/network')?{mainnet:true}:path.endsWith('/voice')?{voice:false}:{}});
  });
  const page=await context.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  try {
   await page.goto(origin+'/app?lang='+lang+'&network='+network,{waitUntil:'commit'});
   await expect(page.locator('.v-preentrada')).toBeVisible();
   await expect(page.locator('.v-preentrada [role=status] > span')).toHaveClass('sr-only');
   await expect(page.locator('.v-preentrada .v-recibo-lineas i')).toHaveCount(3);
   await page.evaluate(()=>{
    window.entryFlashes=[];
    new MutationObserver(()=>{
     for(const node of document.querySelectorAll('[role=status],button')) {
      const opening=/Opening your account|Abriendo tu cuenta/.test(node.textContent) && !node.querySelector('.sr-only') && !node.classList.contains('sr-only');
      const signIn=/^(Entrar con passkey|Sign in with passkey)$/.test(node.textContent.trim());
      if((opening || signIn) && node.getClientRects().length) window.entryFlashes.push(node.textContent);
     }
    }).observe(document.body,{subtree:true,childList:true,characterData:true});
   });
   release();
   await expect(page.locator('.v-portada')).toBeVisible({timeout:20000});
   await expect(page.locator('.v-preentrada')).toHaveCount(0);
   await expect(page.getByRole('button',{name:/^(Entrar con passkey|Sign in with passkey)$/})).toHaveCount(0);
   const visibleOpening=await page.locator('[role=status]').evaluateAll(nodes=>nodes.some(node=>/Opening your account|Abriendo tu cuenta/.test(node.textContent) && !node.querySelector('.sr-only') && !node.classList.contains('sr-only')));
   assert.equal(visibleOpening,false);
   assert.deepEqual(await page.evaluate(()=>window.entryFlashes),[]);
   assert.deepEqual(errors,[]);
  } finally {release();await context.close();}
 }
 console.log('PASS: cold entry keeps the frame and a visual placeholder, without an account-opening message or sign-in flash, in ES/EN on testnet/mainnet.');
} finally {await browser.close();}
