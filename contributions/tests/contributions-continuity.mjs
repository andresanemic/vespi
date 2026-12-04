import assert from 'node:assert/strict';
import { chromium, expect } from 'playwright/test';
import { Keypair } from '@stellar/stellar-sdk/base';
const origin=process.env.VESPI_APP_URL ?? 'http://localhost:3437';
const browser=await chromium.launch({executablePath:process.env.VESPI_CHROMIUM ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const context=await browser.newContext({viewport:{width:390,height:844},locale:'es-CL',reducedMotion:'reduce'});
const identity={account:Keypair.random().publicKey(),displayName:'Participante'};
const other={account:Keypair.random().publicKey(),displayName:'Otra participante'};
await context.addInitScript(x=>localStorage.setItem('vespi-contributions:identity:v1',JSON.stringify(x)),identity);
let reads=0, version=1, hold=false, release, held=false, stress=false;
let coldStart=true, releaseFirstActivity;
const firstActivity=new Promise(resolve=>{releaseFirstActivity=resolve;});
const entry=text=>({root:'a'.repeat(64),digest:'a'.repeat(64),head:'a'.repeat(64),action:'REQUEST',state:'REQUEST',createdAt:'2026-12-02T00:00:00Z',statement:text,context:text});
await context.route('**/api/contributions/**',async route=>{
 const url=new URL(route.request().url()),p=url.pathname;
 let data=p.endsWith('/voice')?{voice:false}:p.endsWith('/network')?{mainnet:true}:p.includes('/profiles/')?identity:{};
 if(p.includes('/activity/')){
  if(coldStart && url.searchParams.get('cursor')==='0') return route.fulfill({json:{cursor:'1',entries:[]}});
  if(coldStart){await firstActivity;coldStart=false;}
  reads++;const captured=version;
  if(hold){held=true;await new Promise(resolve=>{release=resolve});hold=false;}
  const owner=p.endsWith(identity.account)?'Participante':'Otra';
  data={cursor:'0',entries:[entry(`${owner} ${url.searchParams.get('network') ?? 'testnet'} v${captured}`)]};
  if(stress)data.entries=Array.from({length:3},(_,i)=>({...entry('Revisar juntos el registro desde el teléfono y documentar las mejoras de accesibilidad para la siguiente prueba '+(i+1)),root:String(i+1).repeat(64),digest:String(i+1).repeat(64),head:String(i+1).repeat(64)}));
 }
 return route.fulfill({json:data,status:200});
});
const page=await context.newPage();
const refresh=()=>page.evaluate(({account,network})=>window.dispatchEvent(new CustomEvent('vespi:activity-refresh',{detail:{account,network}})),{account:identity.account,network:'testnet'});
try{
 await page.goto(origin+'/app?lang=es');
 await expect(page.getByRole('heading',{name:'Inicio',level:1,exact:true})).toHaveClass('sr-only');
 await expect(page.getByRole('status')).toContainText('Buscando tus aportes');
 await expect(page.getByText('No tienes acciones pendientes.')).toHaveCount(0);
 await expect(page.locator('.v-agenda')).toHaveAttribute('aria-busy','true');
 releaseFirstActivity();
 await expect(page.getByText('Participante testnet v1',{exact:true})).toBeVisible();
 await expect(page.locator('.v-agenda')).toHaveAttribute('aria-busy','false');
 await expect(page.getByRole('heading',{name:'Pendientes 1',exact:true})).toBeVisible();
 await page.setViewportSize({width:1440,height:820});
 for (const label of ['Ver todos','Pedir un aporte']) {
  const link=page.getByRole('link',{name:label,exact:true});
  await expect(link).toHaveCSS('text-decoration-line','none');
  await link.hover();
  await expect(link).toHaveCSS('text-decoration-line','none');
  if(label==='Ver todos') { await link.click(); await expect(page.getByRole('heading',{name:'Mis aportes',exact:true})).toBeVisible({timeout:20000}); }
 }
 await page.goBack();
 await expect(page.getByRole('heading',{name:'Inicio',exact:true})).toBeVisible();
 const row=page.locator('.v-fila-enlace').first();
 await row.hover();
 await expect(row.locator('strong')).toHaveCSS('text-decoration-line','none');
 await expect(row.locator('..')).toHaveCSS('box-shadow','none');
 await page.setViewportSize({width:390,height:844});
 const illustration=page.locator('.studio-illustration img');
 await page.emulateMedia({reducedMotion:'no-preference'});
 const motion=await illustration.evaluate(node=>{
  const style=getComputedStyle(node);
  return {name:style.animationName,iterations:style.animationIterationCount,duration:style.animationDuration};
 });
 assert.notEqual(motion.name,'none','The illustration animates with normal motion');
 assert.equal(motion.iterations,'1','The ambient entrance ends without requiring an ornamental setting');
 assert.ok(Number.parseFloat(motion.duration)<=5);
 await page.setViewportSize({width:1440,height:820});
 for (const name of ['Pedir ayuda','Registrar lo que hicimos']) {
  await page.getByRole('button',{name,exact:true}).hover();
  await expect(illustration.locator('..')).toHaveCSS('transition-duration','0s');
  await expect(illustration.locator('..')).toHaveCSS('translate','none');
 }
 await page.setViewportSize({width:390,height:844});
 await page.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await illustration.evaluate(node=>getComputedStyle(node).animationName),'none','Reduced motion keeps the illustration still');
 if(process.env.VESPI_SCREENSHOT){
  for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:844});
   for(const theme of ['light','dark']){
    if(await page.locator('html').getAttribute('data-theme')!==theme){
     await page.locator('.v-preferencias > summary').click();
     await page.locator('.v-top .theme-switch').click();
     await page.locator('.v-preferencias > summary').click();
    }
    await page.locator('.v-app').evaluate(async element=>{
     const source=getComputedStyle(element,'::before').backgroundImage.match(/url\(["']?(.*?)["']?\)/)?.[1];
     if(source){const image=new Image();image.src=source;await image.decode();}
     await Promise.all([...element.querySelectorAll('img')].map(image=>image.decode()));
    });
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`No overflow at ${width} ${theme}`);
    await expect(page.getByRole('button',{name:'Registrar lo que hicimos',exact:true})).toBeVisible();
    await expect(page.locator('.mobile-network-chip')).toBeVisible();
    await page.screenshot({path:process.env.VESPI_SCREENSHOT.replace('.png',`-${width}-${theme}.png`),fullPage:true});
   }
  }
  await page.setViewportSize({width:390,height:844});
 }
 await page.evaluate(()=>window.originalHeader=document.querySelector('.v-top'));
 for(const [index,title] of [[1,'Mis aportes'],[2,'Mi perfil']]){
  await page.locator('.v-tabs a').nth(index).click();
  await expect(page.getByRole('heading',{name:title,exact:true})).toBeVisible();
  assert.equal(await page.evaluate(()=>window.originalHeader===document.querySelector('.v-top')),true,'Persistent frame survives section click');
 }
 await page.goBack();await expect(page.getByRole('heading',{name:'Mis aportes',exact:true})).toBeVisible();
 await page.goBack();await expect(page.getByRole('heading',{name:'Inicio',exact:true})).toBeVisible();
 assert.equal(reads,1,'Clicks and browser Back share activity, including StrictMode');
 assert.equal(await page.getByRole('main').count(),1,'Single main landmark');
 await page.locator('.v-preferencias > summary').click();
 await expect(page.locator('.v-preferencias').getByRole('button',{name:'ES',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('heading',{name:'Pendientes 1',exact:true})).toBeVisible();
 await expect(page.locator('.v-fila[data-siguiente="elegir"]').first().locator('small')).toHaveText('Invitar a alguien');
 await expect(page.getByRole('button',{name:'Pedir ayuda',exact:true})).toBeEnabled();
 await page.locator('.v-preferencias').getByRole('button',{name:'EN',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Home',exact:true})).toBeVisible();
 await expect(page.locator('.v-preferencias').getByRole('button',{name:'EN',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.locator('.v-preferencias').getByRole('button',{name:'ES',exact:true}).click();
 await page.locator('.v-preferencias > summary').click();
 await expect(page.getByRole('heading',{name:'Inicio',exact:true})).toBeVisible();
 for (const width of [320, 1440]) {
  await page.setViewportSize({width,height:820});
  await expect(page.locator('.v-main')).toBeVisible();
  assert.equal(await page.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight),true,'The workspace and its outside margin fit the viewport');
  assert.equal(await page.locator('.v-main').evaluate(node => node.scrollHeight <= node.clientHeight + 1),true,'A short home does not scroll');
  const sticker=await illustration.boundingBox();
  const action=await page.getByRole('button',{name:'Pedir ayuda',exact:true}).boundingBox();
  if(width<500) {
   assert.ok(sticker.y+sticker.height+5<action.y,'The floating illustration clears the actions');
   const buttons=page.locator('.v-crear-aporte button');
   const leftEdges=await buttons.evaluateAll(nodes=>nodes.map(node=>{
    const range=document.createRange();
    range.selectNodeContents(node.firstChild);
    return range.getBoundingClientRect().left;
   }));
   assert.ok(Math.abs(leftEdges[0]-leftEdges[1])<1,'Both start actions align their labels');
  }
 }
 await page.setViewportSize({width:390,height:844});
 // In-flight dedup, old data retained, and invalidation arriving after signing is queued.
 hold=true;await refresh();await expect.poll(()=>held).toBe(true);
 await expect(page.getByText('Participante testnet v1',{exact:true})).toBeVisible();
 version=2;await refresh();release();
 await expect(page.getByText('Participante testnet v2',{exact:true})).toBeVisible();
 assert.equal(reads,3,'Explicit invalidation during an older read schedules exactly one new read');
 // Account and network scopes never expose each other's rows.
 await page.evaluate(x=>{localStorage.setItem('vespi-contributions:identity:v1',JSON.stringify(x));window.dispatchEvent(new Event('vespi-contributions:identity'));},other);
 await expect(page.getByText('Otra testnet v2',{exact:true})).toBeVisible();
 await expect(page.getByText('Participante testnet v2',{exact:true})).toHaveCount(0);
 await page.locator('.mobile-network-chip').click();
 await page.getByRole('radio',{name:/^Mainnet/}).check();
 await expect(page.getByRole('status')).toContainText('público y permanente');
 await page.getByRole('button',{name:'Continuar',exact:true}).click();
 await expect(page.getByText('Otra mainnet v2',{exact:true})).toBeVisible();
 await expect(page.getByText('Otra testnet v2',{exact:true})).toHaveCount(0);
 const label=await page.locator('.mobile-network-label').boundingBox();assert.ok(label.width>20&&label.height>10,'Mainnet visibly legible on mobile');
 stress=true;
 await page.evaluate(x=>{localStorage.setItem('vespi-contributions:identity:v1',JSON.stringify(x));window.dispatchEvent(new Event('vespi-contributions:identity'));},{...other,displayName:'María de los Ángeles Participante'});
 await expect(page.getByRole('heading',{name:'Pendientes 3',exact:true})).toBeVisible();
 await page.setViewportSize({width:320,height:700});
 await expect(page.locator('.v-fila')).toHaveCount(3);
 await page.locator('.v-fila-enlace').last().scrollIntoViewIfNeeded();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Long names and three complete record titles do not cause horizontal overflow');
 const lastRow=await page.locator('.v-fila-enlace').last().boundingBox(),tabs=await page.locator('.v-tabs').boundingBox();
 assert.ok(lastRow.y+lastRow.height<=tabs.y,'The last record can be read above the fixed navigation');
 const preferences=page.locator('.v-preferencias > summary');
 await preferences.focus();await page.keyboard.press('Enter');
 await expect(page.locator('.v-preferencias .lang-switch')).toBeVisible();
 await page.keyboard.press('Enter');
 await page.getByRole('button',{name:'Registrar lo que hicimos',exact:true}).click();
 await expect(page).toHaveURL(/vista=registro/);
 await expect(page.getByRole('heading',{name:'Registrar un aporte',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Ayudé a alguien',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Alguien me ayudó',exact:true})).toBeVisible();
 await expect(page.locator('.mobile-network-real')).toHaveCount(0);
 await page.locator('.v-preferencias > summary').click();
 await expect(page.locator('.v-preferencias').getByRole('button',{name:'ES',exact:true})).toHaveAttribute('aria-pressed','true');
 assert.equal(new URL(page.url()).searchParams.get('network'),'mainnet');
 assert.equal(new URL(page.url()).searchParams.get('lang'),'es');
 console.log('PASS: persistent header, click/Back dedup, retained refresh, queued invalidation, account/network isolation, precise Mainnet, original registration route.');
}finally{await browser.close();}
