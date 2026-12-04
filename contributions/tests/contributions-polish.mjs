import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';
import { mkdir } from 'node:fs/promises';
import {seedLegacyDraft} from './fixtures/contributions-legacy-draft.mjs';
import { chainFixture, fixtureAccounts } from './fixtures/contributions-chain.mjs';
const origin=process.env.VESPI_APP_URL ?? 'http://localhost:3450';
const fixture=chainFixture('mainnet',{requestText:'Preparar las notas del encuentro',contributionText:'Probamos el registro desde el teléfono, revisamos juntos los pasos de firma y dejamos anotadas las mejoras para que la próxima persona pueda completar su primer aporte con claridad.'});
const identity={account:fixtureAccounts.requester,displayName:'Participante de prueba'};
const browser=await chromium.launch({executablePath:process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 for(const reducedMotion of ['reduce']){
  const context=await browser.newContext({viewport:{width:390,height:844},locale:'es-CL',reducedMotion});
  await context.addInitScript(x=>localStorage.setItem('vespi-contributions:identity:v1',JSON.stringify(x)),identity);
  let releaseChain, chainRequested, pendingRequest=false, firstActivity=true, releaseActivity;
  const activityGate=new Promise(resolve=>{releaseActivity=resolve;});
  const holdChain=new Promise(resolve=>{releaseChain=resolve;});
  const chainWaiting=new Promise(resolve=>{chainRequested=resolve;});
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url()),p=url.pathname;
   const transaction=fixture.records.find(record=>p==='/transactions/'+record.index.txHash);
   if(url.origin==='https://horizon.stellar.org')return route.fulfill({status:transaction?200:404,json:transaction?.horizon??{}});
   if(url.origin!==new URL(origin).origin)return route.continue();
   if(!p.startsWith('/api/contributions/'))return route.continue();
   if(p.includes('/receipts/')){
    const record=fixture.records.find(record=>p.endsWith('/'+record.index.digest));
    if(!record)return route.fulfill({status:404,json:{}});
    return url.searchParams.get('format')==='index'?route.fulfill({json:record.index}):route.fulfill({body:Buffer.from(record.bytes),contentType:'application/json'});
   }
   if(p.includes('/chains/')){
    chainRequested();
    releaseChain(); await holdChain;
   }
   if(p.includes('/activity/') && firstActivity){firstActivity=false;await activityGate;}
   const profiles={[fixtureAccounts.requester]:'Solicitante de prueba',[fixtureAccounts.contributor]:'Contribuidora de prueba'};
   if(p==='/api/contributions/profiles')return route.fulfill({json:{cursor:'0',entries:[{account:fixtureAccounts.contributor,displayName:'Contribuidora de prueba'}]}});
   const data=p.includes('/activity/')?{cursor:'0',entries:fixture.records.filter(record=>record.receipt.actor===identity.account).map(record=>({digest:record.index.digest,root:fixture.root,head:fixture.accept.index.digest,action:record.receipt.kind,state:'ACCEPT',createdAt:record.receipt.createdAt,statement:record.receipt.statement,context:'Revisión de un flujo de billetera'}))}
    :p.includes('/chains/')?{request:fixture.root,head:pendingRequest?fixture.root:fixture.accept.index.digest,kind:pendingRequest?'REQUEST':'ACCEPT'}
    :p.includes('/profiles/')?{account:p.split('/').at(-1),displayName:profiles[p.split('/').at(-1)]}
    :p.endsWith('/network')?{mainnet:true}:p.endsWith('/voice')?{voice:false}:{};
   return route.fulfill({json:data});
  });

  const page=await context.newPage();
  const errors=[]; page.on('pageerror', error=>errors.push(error.message));
  async function theme(next) {
    if(await page.locator('html').getAttribute('data-theme')===next)return;
    await page.locator('.v-preferencias > summary').click();
    await page.locator('.v-top .theme-switch').click();
    await page.locator('.v-preferencias > summary').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme',next);
  }

  await mkdir('output/pulido-final-qa',{recursive:true});
  await page.goto(origin+'/app?lang=es&network=mainnet');
  await expect(page.locator('.v-trabajando')).toContainText('Buscando tus aportes');
  await expect(page.locator('.v-trabajando-marca')).toHaveCSS('animation-name','none');
  await page.screenshot({path:'output/pulido-final-qa/cargando-390.png'});
  releaseActivity();
  await expect(page.locator('.v-trabajando')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Pedir ayuda',exact:true})).toBeVisible();
  await expect(page.getByText(/Tienes \d+ aportes pendientes/)).toHaveCount(0);
  await page.screenshot({path:'output/pulido-final-qa/inicio-390.png'});
  await page.locator('.v-preferencias > summary').click();
  await expect(page.getByText('Idioma',{exact:true})).toHaveCount(0);
  const segments=await page.locator('.v-preferencias .lang-switch button').evaluateAll(items=>items.map(el=>({width:el.getBoundingClientRect().width,font:getComputedStyle(el).fontSize})));
  assert.equal(segments[0].width,segments[1].width); assert.equal(segments[0].font,'14px');
  await page.mouse.click(15,700);
  await expect(page.locator('.v-preferencias')).not.toHaveAttribute('open','');
  const chip=page.locator('.mobile-network-chip');
  await chip.click();
  const dialog=page.locator('.mobile-network-sheet');
  await expect(dialog).toBeVisible();
  await page.screenshot({path:'output/pulido-final-qa/red-390.png'});
  const buttonBox=await chip.boundingBox(), box=await dialog.boundingBox();
  assert.ok(Math.abs(box.y-(buttonBox.y+buttonBox.height+8))<2,'Network sheet anchored below its control');
  assert.ok(box.x>=10 && box.x+box.width<=390-10,'Network sheet stays in the viewport');
  await page.mouse.click(15,700);
  await expect(dialog).not.toBeVisible();
  await page.locator('.v-tabs a[data-section=perfil]').click();
  const copyAccount=page.getByRole('button',{name:'Copiar cuenta',exact:true});
  const restingBox=await copyAccount.boundingBox();
  await copyAccount.hover();
  assert.deepEqual(await copyAccount.boundingBox(),restingBox,'Copy hover keeps its bounds');
  await expect(copyAccount).toHaveCSS('text-decoration-line','none');
  await expect(copyAccount).toHaveCSS('transform','none');
  await copyAccount.press('Shift+Tab');
  await page.keyboard.press('Tab');
  assert.equal(await copyAccount.evaluate(el=>el.matches(':focus-visible')),true,'Copy has keyboard focus');
  await page.evaluate(()=>{navigator.clipboard.writeText=async value=>{window.profileCopiedAccount=value;};});
  await copyAccount.click();
  await expect(page.getByRole('status').filter({hasText:'Cuenta copiada'})).toHaveText('Cuenta copiada');
  await expect(page.locator('.v-feedback')).toBeVisible();
  assert.equal(await page.evaluate(()=>window.profileCopiedAccount),identity.account);
  await expect(page.locator('.v-feedback')).toHaveCount(1);
  await copyAccount.click();
  await expect(page.locator('.v-feedback')).toHaveCount(1);
  const noticeBox=await page.locator('.v-feedback').boundingBox();
  const tabsBox=await page.locator('.v-tabs').boundingBox();
  assert.ok(noticeBox.y+noticeBox.height<=tabsBox.y,'Feedback clears mobile navigation');
  await page.screenshot({path:'output/pulido-final-qa/aviso-cuenta-390.png'});
  await page.getByRole('button',{name:'Cerrar aviso',exact:true}).focus();
  await page.waitForTimeout(6200);
  await expect(page.locator('.v-feedback')).toBeVisible();
  await page.getByRole('button',{name:'Cerrar aviso',exact:true}).click();
  await expect(page.locator('.v-feedback')).toHaveCount(0);
  await copyAccount.click();
  await page.mouse.move(0,0);
  await expect(page.locator('.v-feedback')).toHaveCount(0,{timeout:8000});

  await page.locator('.v-share-card > summary').click();
  await page.locator('.v-share-card input').fill('Diseño de producto y comunidades');
  await page.getByRole('button',{name:'Preparar PNG',exact:true}).click();
  const profile=page.locator('.v-card-preview');
  await expect(profile).toBeVisible({timeout:30000});
  assert.deepEqual(await profile.evaluate(img=>[img.naturalWidth,img.naturalHeight]),[1200,1500]);
  await profile.evaluate(async img=>{const response=await fetch(img.src);const bytes=await response.arrayBuffer();window.profilePng=Array.from(new Uint8Array(bytes));});
  const {writeFile}=await import('node:fs/promises');
  await writeFile('output/pulido-final-qa/perfil.png',Buffer.from(await page.evaluate(()=>window.profilePng)));
  await expect(page.locator('.v-share-card-content')).toHaveCSS('row-gap','16px');
  for (const width of [390,1440]) {
    await page.setViewportSize({width,height:900});
    await page.locator('.v-share-card-actions').scrollIntoViewIfNeeded();
    await page.screenshot({path:`output/pulido-final-qa/controles-perfil-${width}.png`});
    await theme('dark'); await page.screenshot({path:`output/pulido-final-qa/controles-perfil-${width}-dark.png`}); await theme('light');
    const download=page.getByRole('link',{name:'Descargar PNG',exact:true});
    await download.hover(); await expect(download).toHaveCSS('text-decoration-line','none');
  }

  await page.goto(origin+'/app?receipt='+fixture.accept.index.digest+'&lang=es&network=mainnet');
  await expect(page.getByRole('heading',{name:'Aporte aceptado',exact:true})).toBeVisible({timeout:20000});
  await page.locator('.v-compartir-recibo > summary').click();
  await page.getByRole('button',{name:'Mostrar QR',exact:true}).click();
  await expect(page.locator('.v-qr img')).toBeVisible();

  await page.getByRole('button',{name:'Preparar PNG',exact:true}).click();
  await expect(page.locator('.v-card-preview')).toBeVisible({timeout:30000});
  const bytes=await page.locator('.v-card-preview').evaluate(async img=>Array.from(new Uint8Array(await (await fetch(img.src)).arrayBuffer())));
  await writeFile('output/pulido-final-qa/recibo.png',Buffer.from(bytes));
  for(const width of [320,390,1440]) {
    await page.setViewportSize({width,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await expect(page.locator('.v-compartir-recibo .v-share-card-embedded')).toHaveCount(1);
  await expect(page.locator('.v-recibo-lectura > .v-share-card')).toHaveCount(0);
  await expect(page.locator('.share-actions .mobile-action')).toHaveCount(0);
  await page.getByRole('button',{name:'Ocultar QR',exact:true}).click();
  for(const width of [390,1440]) {
    await page.setViewportSize({width,height:900});
    await page.locator('.v-compartir-recibo').scrollIntoViewIfNeeded();
    await page.screenshot({path:`output/pulido-final-qa/controles-recibo-${width}.png`});
    await theme('dark'); await page.screenshot({path:`output/pulido-final-qa/controles-recibo-${width}-dark.png`}); await theme('light');
  }
  await expect(page.locator('.v-recibo-aporte figcaption')).toHaveCSS('color',await page.locator('.v-recibo-aporte').evaluate(el=>getComputedStyle(el).color));
  pendingRequest=true;
  await page.goto(origin+'/app/aportes/'+fixture.root+'?lang=es&network=mainnet');
  await expect(page.locator('.v-invite-form')).toBeVisible({timeout:20000});
  const formBox=await page.locator('.v-invite-form').boundingBox();
  assert.ok(formBox.width>300,'The invitation form uses its desktop column');
  await expect(page.getByRole('heading',{name:'Crea tu enlace para compartir'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Crear enlace para recibir ayuda',exact:true})).toBeVisible();
  await expect(page.locator('.v-invite-form .share-actions')).toHaveCount(0);
  await expect(page.locator('#directory-search')).not.toBeVisible();
  await page.locator('.v-invite-person > summary').click();
  await expect(page.getByText('Buscar a la persona',{exact:true})).toHaveCount(0);
  await page.locator('#directory-search').fill('Contribuidora');
  await expect(page.locator('#directory-search')).toBeFocused();
  await expect(page.getByRole('button',{name:/Contribuidora de prueba · /})).toBeVisible();
  await page.screenshot({path:'output/pulido-final-qa/invitacion-1440.png'});
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'output/pulido-final-qa/invitacion-390.png'});
  await theme('dark'); await page.screenshot({path:'output/pulido-final-qa/invitacion-390-dark.png'}); await theme('light');
  await page.setViewportSize({width:1440,height:900});

  await seedLegacyDraft(page,'mainnet');
  await page.evaluate(account=>{const key='vespi-contributions:draft:'+account+':mainnet:';localStorage.setItem(key+'record',localStorage.getItem(key+'encounter'));},identity.account);
  await page.goto(origin+'/app?vista=registro&lang=es&network=mainnet');
  await expect(page.getByRole('button',{name:'Ayudé a alguien',exact:true})).toBeVisible({timeout:20000});
  const restart=page.getByRole('button',{name:'Empezar de nuevo',exact:true});
  await expect(restart).toBeVisible(); await expect(restart).toHaveClass('mobile-secondary'); await restart.hover();
  await expect(restart).toHaveCSS('text-decoration-line','none');
  await expect(page.locator('.record-choice svg')).toHaveCount(2);
  await expect(page.locator('.record-choice strong').first()).toHaveCSS('text-decoration-line','none');
  await page.screenshot({path:'output/pulido-final-qa/registro-1440.png'});
  await theme('dark'); await page.screenshot({path:'output/pulido-final-qa/registro-1440-dark.png'}); await theme('light');
  await restart.click();
  const restartDialog=page.getByRole('dialog',{name:'¿Empezar de nuevo?'});
  await expect(restartDialog.getByRole('button',{name:'Descartar aporte',exact:true})).toBeVisible();
  await expect(restartDialog.getByRole('button',{name:'Borrar borrador',exact:true})).toHaveCount(0);
  await restartDialog.getByRole('button',{name:'Seguir editando',exact:true}).click();

  await page.goto(origin+'/app/pedir?lang=es&network=mainnet');
  await expect(page.locator('#statement')).toBeVisible();
  await page.locator('#statement').fill('Preparar las notas del encuentro');
  await page.locator('.v-metodo-firma > summary').click();
  await expect(page.locator('.v-metodo-actual')).toContainText('En uso');
  await expect(page.locator('.v-metodo-opciones .mobile-wallet-connect')).toBeVisible();
  await page.locator('.v-metodo-opciones').scrollIntoViewIfNeeded();
  await expect.poll(()=>page.locator('.v-metodo-opciones img').evaluate(img=>img.complete && img.naturalWidth>0)).toBe(true);
  await expect(page.getByText('Revisar no publica la solicitud.',{exact:true})).toHaveCount(0);
  await page.screenshot({path:'output/pulido-final-qa/metodo-firma-abierto.png'});
  await page.locator('.v-metodo-firma > summary').click();
  await expect(page.locator(".mobile-composer-details-heading")).toBeVisible();
  await page.locator("#comment").fill("Notas, enlaces y contexto de la revisión.");
  for(const width of [1440,390,375]) {
    await page.setViewportSize({width,height:900});
    if(width===390) {
      await page.locator('.mobile-composer-disclosure').click();
      await page.locator('.mobile-composer-disclosure').click();
      await page.locator('.mobile-composer-disclosure').click();
      await expect(page.locator('#comment')).toHaveValue('Notas, enlaces y contexto de la revisión.');
    }
    const field=await page.locator('.mobile-composer-field').boundingBox();
    const details=await page.locator('.mobile-composer-details').boundingBox();
    if(width===1440) {
      assert.ok(details.x>=field.x+field.width,'Desktop details use the second column');
      const footer=await page.locator('.mobile-composer-footer').boundingBox();
      assert.ok(footer.y>=Math.max(field.y+field.height,details.y+details.height),'Actions follow both field groups');
      const viewport=await page.locator('.v-main').boundingBox();
      assert.ok(footer.y+footer.height+16<=viewport.y+viewport.height,'Desktop actions leave breathing room below');
    }
    else assert.ok(details.y>=field.y+field.height,'Mobile details stack below the composer');
    const commentBox=await page.locator('#comment').boundingBox();
    assert.ok(commentBox.height>=96 && commentBox.height<136,'Optional comment has its own compact scale');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Expanded details reflow');
    await expect(page.locator('.mobile-composer-recipient button')).toBeDisabled();
    await page.screenshot({path:`output/pulido-final-qa/composer-details-${width}.png`});
    await theme('dark');
    await page.screenshot({path:`output/pulido-final-qa/composer-details-${width}-dark.png`});
    await theme('light');
  }
  const walletContext=await browser.newContext({viewport:{width:1440,height:900},locale:'es-CL',reducedMotion:'reduce'});
  await walletContext.route('**/api/contributions/**',route=>route.fulfill({json:route.request().url().includes('/network')?{mainnet:true}:{voice:false}}));
  const walletPage=await walletContext.newPage();
  await walletPage.goto(origin+'/app/pedir?lang=es&network=mainnet');
  const walletOption=walletPage.locator('.mobile-wallet-option');
  await expect(walletOption).toBeVisible();
  await expect(walletOption.getByRole('button',{name:'Conectar mi billetera',exact:true})).toHaveAccessibleDescription('Varial (antes Freighter)');
  for(const width of [1440,375]) {
    await walletPage.setViewportSize({width,height:900});
    const action=await walletOption.locator('button').boundingBox();
    await expect(walletOption.locator('img')).toBeVisible();
    await expect.poll(()=>walletOption.locator('img').evaluate(img=>img.complete && img.naturalWidth>0)).toBe(true);
    await expect(walletOption.locator('strong')).toHaveText('Varial');
    assert.ok(action.height>=44,'Wallet action remains keyboard/touch accessible');
    await walletPage.screenshot({path:`output/pulido-final-qa/wallet-entry-${width}.png`});
  }
  await walletContext.close();
  assert.deepEqual(errors,[]);
  console.log('PASS: shared buttons with spacing, unified sharing/PNG, ink confirmation, invitation search focus, resumed registration without underlines, common SVG arrows; light/dark and 320/390/1440.');
  await context.close();
 }
} finally { await browser.close(); }
