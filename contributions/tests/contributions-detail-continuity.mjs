import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';
import { chooseLanguage } from './fixtures/choose-language.mjs';
import { chainFixture, fixtureAccounts } from './fixtures/contributions-chain.mjs';
const origin=process.env.VESPI_APP_URL ?? 'http://localhost:3437';
const fixture=chainFixture('mainnet',{contributionText:'Probamos el registro desde el teléfono, revisamos juntos los pasos de firma y dejamos anotadas las mejoras para que la próxima persona pueda completar su primer aporte con claridad.'});
const identity={account:fixtureAccounts.requester,displayName:'Participante de prueba'};
const browser=await chromium.launch({executablePath:process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
try{
 for(const reducedMotion of ['reduce','no-preference']){
  const context=await browser.newContext({viewport:{width:390,height:844},locale:'es-CL',reducedMotion});
  await context.addInitScript(x=>localStorage.setItem('vespi-contributions:identity:v1',JSON.stringify(x)),identity);
  let releaseChain, chainRequested, pendingRequest=false;
  const holdChain=new Promise(resolve=>{releaseChain=resolve;});
  const chainWaiting=new Promise(resolve=>{chainRequested=resolve;});
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url()),p=url.pathname;
   const transaction=fixture.records.find(record=>p==='/transactions/'+record.index.txHash);
   if(url.origin==='https://horizon.stellar.org')return route.fulfill({status:transaction?200:404,json:transaction?.horizon??{}});
   if(url.origin!==new URL(origin).origin)return route.abort();
   if(!p.startsWith('/api/contributions/'))return route.continue();
   if(p.includes('/receipts/')){
    const record=fixture.records.find(record=>p.endsWith('/'+record.index.digest));
    if(!record)return route.fulfill({status:404,json:{}});
    return url.searchParams.get('format')==='index'?route.fulfill({json:record.index}):route.fulfill({body:Buffer.from(record.bytes),contentType:'application/json'});
   }
   if(p.includes('/chains/')){
    chainRequested();
    await holdChain;
   }
   const profiles={[fixtureAccounts.requester]:'Solicitante de prueba',[fixtureAccounts.contributor]:'Contribuidora de prueba'};
   const data=p.includes('/activity/')?{cursor:'0',entries:fixture.records.filter(record=>record.receipt.actor===identity.account).map(record=>({digest:record.index.digest,root:fixture.root,head:fixture.accept.index.digest,action:record.receipt.kind,state:'ACCEPT',createdAt:record.receipt.createdAt,statement:record.receipt.statement,context:'Revisión de un flujo de billetera'}))}
    :p.includes('/chains/')?{request:fixture.root,head:pendingRequest?fixture.root:fixture.accept.index.digest,kind:pendingRequest?'REQUEST':'ACCEPT'}
    :p.includes('/profiles/')?{account:p.split('/').at(-1),displayName:profiles[p.split('/').at(-1)]}
    :p.endsWith('/network')?{mainnet:true}:p.endsWith('/voice')?{voice:false}:{};
   return route.fulfill({json:data});
  });
  const page=await context.newPage();const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto(origin+'/app/aportes?filtro=escritas&lang=es&network=mainnet');
  await expect(page.locator('.v-fila-enlace').first()).toBeVisible();
  const listUrl=page.url();await page.evaluate(()=>window.savedHeader=document.querySelector('.v-top'));
  await page.evaluate(()=>{
   window.receiptTraceMoved=false;
   new MutationObserver(records=>{
    for(const {target} of records) {
     const progress=target.style.getPropertyValue('--recibo-rail');
     if(progress && Number(progress)<1) window.receiptTraceMoved=true;
    }
   }).observe(document.body,{subtree:true,attributes:true,attributeFilter:['style']});
  });
  await page.locator('.v-fila-enlace').first().click();
  try {
   await chainWaiting;
   await expect(page.getByRole('heading',{name:'Aporte',exact:true})).toBeVisible();
   await expect(page.getByRole('heading',{name:'Abrir recibo público',exact:true})).toHaveCount(0);
   await expect(page.locator('.v-hoja-recibo .v-recibo-cargando')).toBeVisible();
   await expect(page.getByRole('heading',{name:'Firma y recibo verificados',exact:true})).toHaveCount(0);
   await expect(page.locator('.mobile-content blockquote')).toHaveCount(0);
   assert.equal(await page.evaluate(()=>window.savedHeader===document.querySelector('.v-top')),true);
  } finally { releaseChain(); }
  await expect(page.locator('.v-recibo-aporte .v-pasos[data-completo] figcaption')).toHaveText('Firmado por las dos personas');
  await expect(page.getByRole('heading',{name:'Aporte aceptado',exact:true})).toBeVisible();
  assert.equal(await page.locator('.v-pasos figcaption').evaluate(node=>getComputedStyle(node).animationName),'none','Confirmation text is immediate, independent of the ornamental seal');
  assert.equal(await page.evaluate(()=>window.savedHeader===document.querySelector('.v-top')),true,'Opening a verified receipt keeps the same frame');
  assert.equal(new URL(page.url()).searchParams.get('network'),'mainnet');
  assert.equal(new URL(page.url()).searchParams.get('lang'),'es');
  assert.equal(await page.getByRole('main').count(),1);
  await expect(page.getByRole('link',{name:'Registrar el apoyo de vuelta',exact:true})).toHaveCSS('text-decoration-line','none');
  await expect(page.getByText('Otras acciones',{exact:true})).toHaveCount(0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'The complete statement fits the mobile reading width');
  await expect(page.locator('.v-recibo-aporte blockquote')).toHaveText(fixture.records.find(record=>record.index.digest===fixture.accept.receipt.subject).receipt.statement);
  const history=page.locator('.v-recibo-historia');
  const stellar=page.getByRole('region',{name:'Registro en Stellar'});
  await stellar.scrollIntoViewIfNeeded();
  if(reducedMotion==='no-preference') await expect.poll(()=>page.evaluate(()=>window.receiptTraceMoved)).toBe(true);
  else assert.equal(await page.evaluate(()=>window.receiptTraceMoved),false);
  const proof=stellar.locator('.v-verificable');
  const result=stellar.getByRole('link',{name:'Verificar recibo en Stellar'});
  await expect(stellar.getByText('Mainnet',{exact:true})).toBeVisible();
  await expect(result).toHaveAttribute('href',new RegExp('network=mainnet'));
  for (const [index,stage] of ['Lo pedido','La entrega aceptada','La aceptación'].entries()) {
   const transaction=stellar.getByRole('link',{name:'Verificar: '+stage});
   await expect(transaction).toBeVisible();
   await expect(transaction).toHaveAttribute('href',new RegExp('/tx/'+fixture.records[index].index.txHash+'$'));
  }
  await page.setViewportSize({width:1440,height:900});
  const contribution=await page.locator('.v-recibo-aporte').boundingBox(), panel=await stellar.boundingBox();
  assert.ok(panel.x>=contribution.x+contribution.width && Math.abs(panel.y-contribution.y)<3,'On desktop Stellar verifies the receipt beside its main text');
  await page.setViewportSize({width:320,height:660});
  assert.ok(await page.locator('.v-main').evaluate(element=>element.scrollWidth<=element.clientWidth),'A long receipt fits the narrow window');
  await page.setViewportSize({width:390,height:844});
  const inset=await page.locator('.v-main').evaluate(element=>{
   const style=getComputedStyle(element);
   return [parseInt(style.borderTopWidth),parseInt(style.borderBottomWidth),parseInt(style.paddingInlineStart)];
  });
  assert.ok(inset.every(value=>value>=12),'The reading surface has a visible inset on every scroll position');
  assert.equal(await history.evaluate(node=>node.open),false,'Signed history is available without crowding the first view');
  assert.equal(await proof.evaluate(node=>node.open),false,'Technical proof starts collapsed');
  await history.locator('summary').click();
  await expect(history.locator('[data-paso="REQUEST"] blockquote')).toHaveText(fixture.records[0].receipt.statement);
  await expect(history.locator('[data-paso="CONTRIBUTE"] blockquote')).toHaveText(fixture.records[1].receipt.statement);
  await expect(history.locator('[data-paso="ACCEPT"] blockquote')).toHaveText(fixture.accept.receipt.statement);
  const alignment=await history.locator('[data-paso] blockquote').evaluateAll(entries=>entries.map(entry=>entry.getBoundingClientRect().left));
  assert.ok(alignment.every(left=>Math.abs(left-alignment[0])<1),'The history reads from one margin');
  await expect(history.getByRole('link',{name:'Ver el último paso firmado'})).toHaveCount(0);
  if(process.env.VESPI_DETAIL_SCREENSHOT && reducedMotion==='reduce')await page.screenshot({path:process.env.VESPI_DETAIL_SCREENSHOT.replace('.png','-history.png'),fullPage:true});
  await history.locator('summary').click();
  await proof.locator('summary').click();
  await expect(proof.getByText(fixture.accept.index.digest,{exact:true})).toBeVisible();
  await proof.locator('summary').click();
  if(process.env.VESPI_DETAIL_SCREENSHOT && reducedMotion==='reduce'){
   for(const width of [390,1440]){
    await page.setViewportSize({width,height:900});
    for(const theme of ['light','dark']){
     const current=await page.locator('html').getAttribute('data-theme');
     if(current!==theme){
      await page.locator('.v-preferencias > summary').click();
      await page.locator('.v-top .theme-switch').click();
      await page.locator('.v-preferencias > summary').click();
     }
    await page.locator('.v-main').evaluate(element=>{element.scrollTop=0;});
     await page.screenshot({path:process.env.VESPI_DETAIL_SCREENSHOT.replace('.png',`-${width}-${theme}.png`),fullPage:true});
    }
   }
   await page.setViewportSize({width:390,height:844});
  }

  await page.goBack();await expect(page).toHaveURL(listUrl);
  await expect(page.locator('.v-fila-enlace').first()).toBeFocused();
  if (reducedMotion === 'no-preference') {
   await page.locator('.v-fila-enlace').first().click();
   await expect(page.getByRole('heading',{name:'Aporte aceptado',exact:true})).toBeVisible();
   await chooseLanguage(page,'en');
   await page.locator('.v-volver').click();
   await expect(page).toHaveURL(url=>url.pathname==='/app/aportes' && url.searchParams.get('lang')==='en' && url.searchParams.get('filtro')==='escritas');
   await expect(page.locator('.v-fila-enlace').first()).toBeFocused();
  }
  assert.equal(await page.evaluate(()=>window.savedHeader===document.querySelector('.v-top')),true,'Back preserves the frame and selected filter');
  if (reducedMotion === 'no-preference') {
   pendingRequest=true;
   await page.goto(origin+'/app?receipt='+fixture.root+'&lang=es&network=mainnet');
   const actions=page.getByRole('region',{name:'Falta la entrega'});
   await expect(actions.getByRole('button',{name:'Compartir solicitud'})).toHaveCount(0);
   await expect(actions.locator('.mobile-action')).toHaveCount(0);
   await expect(actions.getByRole('link',{name:'Autorizar cuenta para entregar'})).toBeVisible();
   await page.getByText('Firmas y verificación',{exact:true}).click();
   const proofLink=page.locator('.v-recibo-transacciones a').first();
   for(const width of [390,1440]) {
    await page.setViewportSize({width,height:900});
    const label=await proofLink.locator('.v-recibo-paso').boundingBox();
    const icon=await proofLink.locator('svg').boundingBox();
    assert.ok(Math.abs(label.y+label.height/2-icon.y-icon.height/2)<2,'Proof label and chevron stay on the same line');
   }
   await expect(page.getByText('Leer el recorrido del aporte')).toHaveCount(0);
   await expect(page.getByText('Estado actual no disponible.')).toHaveCount(0);
  }
  assert.deepEqual(errors,[]);
  await context.close();
 }
 console.log('PASS: signed fixture receipt verifies, confirmation is immediate, list/detail/Back keep frame/filter/lang/network, with normal and reduced motion. Horizon and HTTP are simulated.');
}finally{await browser.close();}
