import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';
import { mkdir } from 'node:fs/promises';

const origin=process.env.VESPI_APP_URL ?? 'http://localhost:3451';
const browser=await chromium.launch({executablePath:process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const paths=['/app','/app/pedir','/app/aportes','/app/perfil','/app?vista=aportes&accion=pedir'];
try {
  await mkdir('output/pulido-final-qa',{recursive:true});
  for(const lang of ['es','en']) for(const network of ['testnet','mainnet']) {
    const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    await context.route('**/api/contributions/**',route=>route.fulfill({json:route.request().url().includes('/network')?{mainnet:true}:{voice:false}}));
    const page=await context.newPage();
    const errors=[]; page.on('pageerror',error=>errors.push(error.message));
    for(const path of paths) {
      const url=new URL(path,origin); url.searchParams.set('lang',lang);url.searchParams.set('network',network);
      await page.goto(url.href);
      await expect(page.getByRole('button',{name:lang==='es'?'Entrar con passkey':'Sign in with a passkey',exact:true})).toBeVisible();
      await expect(page.locator('.v-acceso'),path+' uses the current sign-in frame').toBeVisible();
      await expect(page.locator('.v-acceso-ajustes')).toHaveCount(1);
      await expect(page.getByText(lang==='es'?'Ayuda para entrar':'Sign-in help',{exact:true})).toHaveCount(0);
      await expect(page.getByRole('button',{name:lang==='es'?'Entrar con clave de este dispositivo':'Sign in with key on this device',exact:true})).toHaveCount(0);
      await expect(page.getByRole('button',{name:lang==='es'?'Crear cuenta con passkey':'Create account with a passkey',exact:true})).toBeVisible();
      if(network==='mainnet' && path==='/app/pedir') await expect(page.getByRole('button',{name:lang==='es'?'Conectar mi billetera':'Connect my wallet',exact:true})).toBeVisible();
      await expect(page.locator('.v-pie-acceso')).toHaveCount(1);
      await expect(page.locator('.v-ingreso:not(.v-acceso)')).toHaveCount(0);
      for(const width of [1440,375]) {
        await page.setViewportSize({width,height:844});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,path+' reflows');
        if(path==='/app/pedir' && lang==='es' && network==='mainnet')
          await page.screenshot({path:`output/pulido-final-qa/acceso-actual-${width}.png`});
      }
      assert.equal(new URL(page.url()).searchParams.get('network'),network);
    }
    assert.deepEqual(errors,[]);
    await context.close();
  }
  console.log('PASS: five entry routes use the current frame in ES/EN, testnet/mainnet, desktop/mobile, with no old sign-in branch.');
} finally {await browser.close();}
