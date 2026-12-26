import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import { spawn,spawnSync } from 'node:child_process';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import vm from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import QRCode from 'qrcode';
import sharp from 'sharp';
import {elapsedFromServerAnchor,formatKitchenElapsed} from '../public/features/kitchen/timer.js';

let processServer,base,temp,testPort,managerCookie,kitchenCookie;
const staffCookies=new Map();
async function request(path,{method='GET',body,cookie}={}) {
  const response=await fetch(base+path,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(cookie?{cookie}: {})},body:body?JSON.stringify(body):undefined});
  const data=response.status===204?null:await response.json();return {response,data};
}
async function login(username){const body=username==='gerente'?{username,pin:'1234'}:{username,password:`Teste-seguro-${username}`};const {response}=await request('/api/restaurants/koi-sushi/login',{method:'POST',cookie:staffCookies.get(username),body});assert.equal(response.status,200);const cookies=response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');staffCookies.set(username,cookies);return cookies;}
async function acceptInvite(activationUrl,password){const inviteUrl=new URL(activationUrl);assert.ok(!['localhost','127.0.0.1','::1'].includes(inviteUrl.hostname));const token=inviteUrl.searchParams.get('invite'),{response}=await request('/api/restaurants/koi-sushi/invite/accept',{method:'POST',body:{token,password}});assert.equal(response.status,200);return response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');}
async function createStaff(username,displayName,roleKey){const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),role=state.data.roles.find(item=>item.role_key===roleKey),created=await request('/api/restaurants/koi-sushi/staff/users',{method:'POST',cookie:managerCookie,body:{username,displayName,fullName:displayName,roleId:role.id}});assert.equal(created.response.status,201);staffCookies.set(username,await acceptInvite(created.data.activationUrl,`Teste-seguro-${username}`));return created.data;}
async function publicTabPath(code,suffix=''){const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});assert.equal(state.response.status,200);const tab=state.data.tabs.find(item=>item.code===code);assert.ok(tab,`Comanda interna ${code} ausente`);return `/api/public/koi-sushi/tab/${tab.customer_token}${suffix}`;}

before(async()=>{
  temp=await mkdtemp(join(tmpdir(),'mesaflow-test-'));const server=new (await import('node:net')).Server();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));testPort=server.address().port;await new Promise(resolve=>server.close(resolve));
  base=`http://127.0.0.1:${testPort}`;processServer=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(testPort),PUBLIC_BASE_URL:'',MESAFLOW_DB:join(temp,'test.sqlite')},stdio:'ignore'});
  for(let i=0;i<100;i++){try{const r=await fetch(base+'/api/health');if(r.ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,50));}
  const health=await fetch(base+'/api/health');assert.equal(health.status,200);managerCookie=await login('gerente');for(const username of ['cozinha','garcom']){const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),member=state.data.staff.find(user=>user.username===username),issued=await request(`/api/restaurants/koi-sushi/staff/users/${member.id}/invite`,{method:'POST',cookie:managerCookie});staffCookies.set(username,await acceptInvite(issued.data.activationUrl,`Teste-seguro-${username}`));}kitchenCookie=staffCookies.get('cozinha');
});
after(async()=>{if(processServer&&!processServer.killed){processServer.kill();await Promise.race([once(processServer,'exit'),new Promise(resolve=>setTimeout(resolve,1000))]);}if(temp)await rm(temp,{recursive:true,force:true});});

test('QR usa token privado por comanda e rejeita código interno ou token adulterado',async()=>{
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});
  const first=state.data.tabs.find(tab=>tab.code==='KOI-101'),second=state.data.tabs.find(tab=>tab.code==='KOI-D01');
  assert.ok(first.customer_token);assert.ok(second.customer_token);assert.notEqual(first.customer_token,first.code);assert.notEqual(first.customer_token,second.customer_token);
  const valid=await request(`/api/public/koi-sushi/tab/${first.customer_token}`);assert.equal(valid.response.status,200);assert.equal(valid.data.tab.code,first.code);assert.equal(valid.data.tab.customer_token,undefined);
  const internalCode=await request('/api/public/koi-sushi/tab/KOI-101');assert.equal(internalCode.response.status,404);
  const swapped=await request(`/api/public/koi-sushi/tab/${first.customer_token.slice(0,-1)}${first.customer_token.endsWith('A')?'B':'A'}`);assert.equal(swapped.response.status,404);
  const other=await request(`/api/public/koi-sushi/tab/${second.customer_token}`);assert.equal(other.response.status,200);assert.notEqual(other.data.tab.id,valid.data.tab.id);
});

test('cliente abre cardápio sem conta e gerente vê a operação autenticada',async()=>{
  const guest=await request(await publicTabPath('KOI-101'));assert.equal(guest.response.status,200);assert.equal(guest.data.restaurant.name,'Koi Sushi');assert.ok(guest.data.products.some(p=>p.kind==='festival'));
  assert.equal(guest.data.tab.festivalGuests,0);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});assert.equal(state.response.status,200);assert.equal(state.data.currentUser.role,'manager');
  const denied=await request('/api/restaurants/koi-sushi/staff/state');assert.equal(denied.response.status,401);
});

test('React preview is served on demand while the current frontend remains the default',async()=>{
  const legacy=await fetch(base+'/r/koi-sushi/equipe'),legacyHtml=await legacy.text();
  assert.equal(legacy.status,200);assert.match(legacyHtml,/src="\/app\.js"/);
  const preview=await fetch(base+'/r/koi-sushi/equipe?ui=react'),previewHtml=await preview.text();
  assert.equal(preview.status,200);assert.match(previewHtml,/\/react\/assets\/index-[\w-]+\.js/);
  const scriptPath=previewHtml.match(/src="([^"]+\.js)"/)?.[1];assert.ok(scriptPath);
  const script=await fetch(base+scriptPath);assert.equal(script.status,200);assert.match(script.headers.get('content-type')||'',/javascript/);
  const landing=await fetch(base+'/r/koi-sushi?ui=react'),landingHtml=await landing.text();
  assert.equal(landing.status,200);assert.match(landingHtml,/\/react\/assets\/index-[\w-]+\.js/);
  const defaultLanding=await fetch(base+'/r/koi-sushi'),defaultLandingHtml=await defaultLanding.text();
  assert.equal(defaultLanding.status,200);assert.match(defaultLandingHtml,/src="\/app\.js"/);
});

test('temporizador da cozinha formata duração sem depender do relógio do dispositivo',()=>{
  assert.equal(formatKitchenElapsed(0),'00:00');
  assert.equal(formatKitchenElapsed(65_999),'01:05');
  assert.equal(formatKitchenElapsed(3_599_999),'59:59');
  assert.equal(formatKitchenElapsed(3_661_999),'1:01:01');
  assert.equal(formatKitchenElapsed(Number.NaN),'—');
  assert.equal(formatKitchenElapsed(-1),'—');
  const serverTimeMs=Date.parse('2026-12-25T12:03:00Z');
  assert.equal(elapsedFromServerAnchor({startedAt:'2026-12-25 12:00:00',serverTimeMs,anchorPerformanceMs:100,nowPerformanceMs:2500}),182_400);
  assert.equal(elapsedFromServerAnchor({startedAt:'invalid',serverTimeMs,anchorPerformanceMs:100,nowPerformanceMs:2500}),null);
  assert.equal(elapsedFromServerAnchor({startedAt:'2026-12-25 12:00:00',serverTimeMs:null,anchorPerformanceMs:100,nowPerformanceMs:2500}),null);
});

test('demonstracao mantem duas promocoes ativas e aplica temaki cortesia ao festival',async()=>{
  const menu=await request(await publicTabPath('KOI-101')),benefit=menu.data.promotions.find(p=>p.kind==='festival_benefit');
  assert.ok(menu.data.promotions.length>=2);assert.ok(menu.data.promotions.every(p=>p.active));
  assert.equal(benefit.name,'Festival: 2 temakis de salmão por pessoa');assert.deepEqual(benefit.days,[]);assert.equal(benefit.benefit_per_guest,2);
  const temaki=menu.data.products.find(p=>p.name==='Temaki salmão'),festival=menu.data.products.find(p=>p.name==='Festival adulto');
  const noFestival=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:7,label:'Teste sem festival'}});
  const regular=await request(await publicTabPath(noFestival.data.code,'/estimate'),{method:'POST',body:{items:[{productId:temaki.id,quantity:1}]}});
  assert.equal(regular.data.items[0].freeQuantity,0);assert.equal(regular.data.totalCents,3290);
  const withFestival=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:8,label:'Teste com festival'}});
  const estimate=await request(await publicTabPath(withFestival.data.code,'/estimate'),{method:'POST',body:{items:[{productId:festival.id,quantity:1},{productId:temaki.id,quantity:3}]}});
  const temakiLine=estimate.data.items.find(item=>item.productId===temaki.id);
  assert.equal(estimate.data.festivalGuests,1);assert.equal(temakiLine.freeQuantity,2);assert.equal(temakiLine.lineTotalCents,3290);assert.equal(estimate.data.totalCents,12280);
});

test('landing pública orienta acesso por QR e cardápio não expõe comandas',async()=>{
  const page=await fetch(base+'/'),html=await page.text();assert.equal(page.status,200);assert.match(html,/app\.js/);
  const landing=await request('/api/public/koi-sushi/landing');assert.equal(landing.response.status,200);assert.equal(landing.data.qrMode,'table');assert.equal(landing.data.restaurant.slug,'koi-sushi');assert.ok(landing.data.categories.length);assert.ok(landing.data.products.length);assert.ok(Array.isArray(landing.data.promotions));
  for(const key of ['tabs','orders','calls','totalCents','customerToken'])assert.equal(Object.hasOwn(landing.data,key),false,`landing não deve expor ${key}`);
  assert.equal((await request('/api/public/restaurante-inexistente/landing')).response.status,404);
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),landingSource=await readFile(new URL('../public/landing/landing.js',import.meta.url),'utf8'),story=await readFile(new URL('../public/landing/narrative-story.js',import.meta.url),'utf8'),section=await readFile(new URL('../public/landing/narrative-section.js',import.meta.url),'utf8'),serviceDemo=await readFile(new URL('../public/landing/service-demo.js',import.meta.url),'utf8'),phone=await readFile(new URL('../public/landing/smartphone-demo.js',import.meta.url),'utf8'),assets=await readFile(new URL('../public/landing/scene-assets.js',import.meta.url),'utf8'),landingCss=await readFile(new URL('../public/landing/landing.css',import.meta.url),'utf8');
  assert.match(app,/import\('\.\/landing\/landing\.js'\)/);assert.match(app,/mesaflow:open-qr-scanner/);assert.match(app,/function openCustomerQrScanner/);assert.doesNotMatch(app,/data-demo-code/);
  assert.match(landingSource,/mountLandingDemo/);assert.match(landingSource,/mountReadOnlyMenu/);assert.match(landingSource,/renderLandingStory/);assert.match(landingSource,/prefers-reduced-motion/);assert.doesNotMatch(landingSource,/method:\s*['"]POST/);
  assert.match(story,/ScrollTrigger/);assert.match(story,/toggleActions:'play none none none'/);assert.match(story,/scrub:\.8/);assert.match(story,/chef\?4:16/);assert.match(story,/chef\?\.995:\.985/);assert.match(story,/amplitude=element\.closest\('\[data-cast-role="chef"\]'\)\?2:6/);assert.match(section,/data-enter/);assert.doesNotMatch(story,/pin:/);
  assert.match(section,/scene\.layout/);assert.match(section,/data-story-layer/);assert.match(section,/data-demo-call/);assert.match(section,/data-demo-progress/);assert.match(serviceDemo,/duration:5\.6/);assert.match(serviceDemo,/duration:22/);assert.doesNotMatch(section,/fetch\(|XMLHttpRequest|\/api\//);const {renderNarrativeSection}=await import('../public/landing/narrative-section.js');for(const layout of ['editorial','spotlight','immersive'])assert.match(renderNarrativeSection({id:'layout-check',layout,title:'Cena',description:'Texto curto.'}),new RegExp(`story-section--${layout}`));
  assert.match(phone,/data-demo-category/);assert.match(phone,/data-demo-product/);assert.match(phone,/renderProductCard/);assert.match(phone,/mountReadOnlyMenu/);assert.doesNotMatch(phone,/fetch\(|XMLHttpRequest|\/api\/|data-add/);
  const {landingSceneAssets,landingAssetFiles}=await import('../public/landing/scene-assets.js');assert.equal(landingAssetFiles.length,17);assert.ok(landingAssetFiles.every(file=>file.format==='webp'&&file.transparent&&file.visibleBounds.bottom>.89));assert.match(landingSceneAssets.qrTableCard.src,/scene-02-qr-scan-table-card\.webp/);for(const asset of landingAssetFiles){const response=await fetch(base+asset.src);assert.equal(response.status,200,`asset ausente: ${asset.src}`);assert.match(response.headers.get('content-type'),/image\/webp/);}
  const {renderLandingStory}=await import('../public/landing/narrative-story.js'),tableStory=renderLandingStory({qrMode:'table',hasFestival:true}),cardStory=renderLandingStory({qrMode:'cards',hasFestival:true});for(const title of ['Mais sabor.','Menos espera.','Sinta-se em casa.','Tudo começa com um QR Code.','Escolha entre à la carte e festival.','Explore o cardápio.','Faça seu pedido pelo celular.','A equipe está ocupada?','Acompanhe e consulte pelo celular.','Aproveite cada momento.','Agora é só aproveitar.'])assert.ok(tableStory.includes(title),`título ausente: ${title}`);assert.match(tableStory,/story-object--table-qr/);assert.match(tableStory,/baseline-shift/);assert.match(cardStory,/scene-02-qr-scan-table-card\.webp/);assert.match(cardStory,/data-phone-mount/);assert.match(tableStory,/nenhum chamado será enviado/i);assert.match(tableStory,/itens disponíveis no buffet/i);assert.match(tableStory,/Solicitar atendimento/);assert.doesNotMatch(tableStory,/Do nosso balcão à sua mesa/);
  assert.match(assets,/landingCharacterAssetFiles/);assert.match(assets,/scene-02-qr-scan-table-card\.webp/);assert.match(landingCss,/story-art--kitchen-story \.story-slot--chef\{top:10px;right:auto;bottom:var\(--baseline-shift,0%\);left:50%;width:min\(100%,420px\);height:auto;transform:translateX\(-50%\)/);assert.match(landingCss,/container-type:inline-size/);assert.match(landingCss,/overflow-y:auto/);assert.match(landingCss,/top:72px/);assert.match(landingCss,/prefers-reduced-motion/);assert.match(landingCss,/@media\(max-width:700px\)/);assert.doesNotMatch(landingCss,/landing-(?:server|guest)/);const baseCss=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');assert.doesNotMatch(baseCss,/landing-story-stage|landing-phone-screen|landing-server|landing-guest/);
  const db=new DatabaseSync(join(temp,'test.sqlite'));db.prepare("UPDATE restaurant_qr_settings SET qr_mode='cards' WHERE restaurant_id=(SELECT id FROM restaurants WHERE slug='koi-sushi')").run();db.close();const cards=await request('/api/public/koi-sushi/landing');assert.equal(cards.data.qrMode,'cards');const restore=new DatabaseSync(join(temp,'test.sqlite'));restore.prepare("UPDATE restaurant_qr_settings SET qr_mode='table' WHERE restaurant_id=(SELECT id FROM restaurants WHERE slug='koi-sushi')").run();restore.close();
});

test('landing fixes a coherent cast across eight combinations and falls back per role',async()=>{
  const {landingCharacterCatalogue,landingCharacterCatalogues,landingCharacterAssetFilesByStyle,landingCastRoles,characterAsset}=await import('../public/landing/character-assets.js');
  const {LANDING_ART_STYLE,landingArtStyles}=await import('../public/landing/art-style.js');
  const {characterCastCombinations,characterCastKey,chooseCharacterCast,resolveLandingCharacterCast}=await import('../public/landing/character-cast.js');
  const {renderLandingStory}=await import('../public/landing/narrative-story.js');assert.match(renderLandingStory(),/data-art-style="stylized-3d"/);
  const combinations=characterCastCombinations();assert.equal(combinations.length,8);assert.deepEqual(landingCastRoles,['customer','waiter','chef']);
  assert.equal(LANDING_ART_STYLE,'stylized-3d');assert.deepEqual(Object.keys(landingArtStyles).sort(),['semi-realistic','stylized-3d']);
  for(const style of Object.keys(landingArtStyles)){
    assert.equal(characterCastCombinations(landingCastRoles,style).length,8);
    for(const asset of landingCharacterAssetFilesByStyle[style]){assert.ok(asset.src.startsWith(`/images/landing/${style}/`));const response=await fetch(base+asset.src);assert.equal(response.status,200,`asset ausente: ${asset.src}`);assert.match(response.headers.get('content-type'),/image\/webp/);}
    for(const cast of characterCastCombinations(landingCastRoles,style)){
      const story=renderLandingStory({cast,artStyle:style});assert.match(story,new RegExp(`data-art-style="${style}"`));
      for(const role of landingCastRoles)for(const action of landingCharacterCatalogues[style][role].actions){const asset=characterAsset(cast,role,action,style);assert.ok(story.includes(asset.src),`${style}/${role}/${cast[role]}/${action} ausente`);assert.ok(asset.src.startsWith(`/images/landing/${style}/`));}
      assert.ok(!story.includes(`/images/landing/${style==='stylized-3d'?'semi-realistic':'stylized-3d'}/`),`misturou estilo ${style}`);
    }
  }
  for(const cast of combinations){
    const story=renderLandingStory({qrMode:'table',hasFestival:false,cast});
    for(const role of landingCastRoles){
      for(const action of landingCharacterCatalogue[role].actions){const asset=characterAsset(cast,role,action);assert.ok(story.includes(asset.src),`${role}/${cast[role]}/${action} absent`);}
      for(const [variant,actions] of Object.entries(landingCharacterCatalogue[role].variants))if(variant!==cast[role])for(const [action,asset] of Object.entries(actions)){const serviceColleague=role==='waiter'&&action==='carryingTray';if(!serviceColleague)assert.ok(!story.includes(asset.src),`mixed variant: ${role}/${variant}`);}
    }
  }
  for(const cast of combinations){const next=chooseCharacterCast({previousKey:characterCastKey(cast),random:()=>0});assert.notEqual(characterCastKey(next),characterCastKey(cast));}
  const loaded=[],noFallback=await resolveLandingCharacterCast({restaurantSlug:'koi-sushi',storage:{getItem:()=>null,setItem(){}},random:()=>.5,loadAsset:async src=>loaded.push(src)});
  assert.deepEqual(new Set(loaded),new Set(landingCastRoles.flatMap(role=>Object.values(landingCharacterCatalogue[role].variants[noFallback[role]]).map(asset=>asset.src))));
  const saved=new Map(),storage={getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value)};let failedSrc='';
  const resolved=await resolveLandingCharacterCast({restaurantSlug:'koi-sushi',storage,random:()=>0,loadAsset:async src=>{if(src.includes('customer-raised-hand.webp')&&!src.includes('-v02.webp')){failedSrc=src;throw new Error('simulated unavailable asset');}}});
  assert.equal(resolved.customer,'v02');assert.equal(resolved.waiter,'v01');assert.equal(resolved.chef,'v01');assert.ok(failedSrc);assert.equal(saved.size,1);assert.equal(saved.get('mesaflow:landing-cast:v1:koi-sushi'),characterCastKey(resolved));
  const fallbackStory=renderLandingStory({cast:resolved});for(const asset of Object.values(landingCharacterCatalogue.customer.variants.v02))assert.ok(fallbackStory.includes(asset.src));for(const asset of Object.values(landingCharacterCatalogue.customer.variants.v01))assert.ok(!fallbackStory.includes(asset.src));
});

test('customer, team and management routes load directly; old QR links redirect',async()=>{
  const staffState=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),cleanTab=staffState.data.tabs.find(tab=>tab.code==='KOI-101');
  for(const path of [`/r/koi-sushi/mesa/${cleanTab.customer_token}`,`/r/koi-sushi/mesa-fixa/${staffState.data.tables[0].table_token}`,'/r/koi-sushi/equipe','/r/koi-sushi/gestao']){
    const response=await fetch(base+path);assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/html/);assert.match(await response.text(),/id="app"/);
  }
  const old=await fetch(`${base}/?restaurant=koi-sushi&tab=KOI-101`,{redirect:'manual'});assert.equal(old.status,302);assert.equal(old.headers.get('location'),'/');
});

test('texto do carrinho explica cortesias e conserva caracteres UTF-8',async()=>{
  const source=await readFile(new URL('../public/features/menu/customer-ordering.js',import.meta.url),'utf8'),app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
  assert.match(source,/data-promotion-note/);assert.match(source,/note-input/);assert.match(source,/send-order/);assert.match(app,/CONFIRME A A/);
  assert.doesNotMatch(source,/A A\?\?O|Observa\?\?|Sem op\?\?es|pedido \? cozinha|ser\? removido/);
});

test('tema usa contraste dourado e aplica a cor nos portais sem verde',async()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),customer=await readFile(new URL('../public/features/menu/customer-ordering.js',import.meta.url),'utf8'),css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8'),settings=await readFile(new URL('../public/features/settings/view.js',import.meta.url),'utf8');
  assert.match(app,/function applyBrandTheme/);assert.match(customer,/applyBrandTheme\(customer\.restaurant\)/);assert.match(app,/applyBrandTheme\(data\.restaurant\)/);assert.match(settings,/A cor de destaque se aplica/);
  assert.match(css,/button\.primary\{[^}]*color:#fff/);assert.match(css,/--gold-deep:/);assert.match(css,/color-mix\(in srgb,var\(--gold\)/);assert.doesNotMatch(css,/--green|var\(--green\)|#91c6a0/i);
});

test('staff state and actions follow role permissions',async()=>{
  const serverCookie=await login('garcom'),manager=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),server=await request('/api/restaurants/koi-sushi/staff/state',{cookie:serverCookie}),kitchen=await request('/api/restaurants/koi-sushi/staff/state',{cookie:kitchenCookie});
  assert.ok(manager.data.staff.length);assert.equal(server.data.staff,undefined);assert.ok(Array.isArray(server.data.calls));assert.ok(server.data.tables.length);assert.deepEqual(kitchen.data.calls,[]);assert.ok(Array.isArray(kitchen.data.tables));assert.ok(kitchen.data.orders.length);
  const demoCall=kitchen.data.orders.length&&((await request(await publicTabPath('KOI-D02','/calls'),{method:'POST',body:{message:'teste'}})).data.id);
  const deniedCall=await request(`/api/restaurants/koi-sushi/staff/calls/${demoCall}/claim`,{method:'PATCH',cookie:kitchenCookie});assert.equal(deniedCall.response.status,kitchen.data.currentUser.permissions.manageCalls?200:403);
  const deniedQr=await fetch(`${base}/api/restaurants/koi-sushi/staff/tables/${manager.data.tables[0].id}/qr.svg`,{headers:{cookie:kitchenCookie}});assert.equal(deniedQr.status,kitchen.data.currentUser.permissions.manageTables?200:403);
  const newOrder=kitchen.data.orders.find(order=>order.status==='new');assert.ok(newOrder);
  const skipped=await request(`/api/restaurants/koi-sushi/staff/orders/${newOrder.id}`,{method:'PATCH',cookie:kitchenCookie,body:{status:'ready'}});assert.equal(skipped.response.status,403);
  const forbidden=await request('/api/restaurants/koi-sushi/staff/products',{method:'POST',cookie:serverCookie,body:{name:'Blocked'}});assert.equal(forbidden.response.status,403);
});

test('MESA-026 equipe configura permissões por modal e oferece busca de funcionários',async()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),team=await readFile(new URL('../public/features/team/view.js',import.meta.url),'utf8'),css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8'),teamCss=await readFile(new URL('../public/features/team/team.css',import.meta.url),'utf8');
  assert.match(app,/data-staff-configure/);assert.match(app,/data-team-search-input/);assert.match(app,/data-team-empty/);assert.match(team,/function normalizeTeamSearch/);assert.match(app,/function showStaffPermissionsEditor/);assert.match(app,/data-staff-permission-form/);assert.match(app,/data-staff-permission-close/);assert.match(app,/member\.id===data\.currentUser\.id/);assert.match(team,/data-team-search="\$\{esc\(search\)\}"/);
  assert.doesNotMatch(app,/class="staff-permission-editor"/);assert.match(teamCss,/\.staff-member\[hidden\]\{display:none\}/);assert.match(teamCss,/\.staff-permissions-dialog/);
  assert.match(app,/data-staff-add/);assert.match(app,/function showStaffCreateDialog/);assert.match(app,/data-staff-create-form/);assert.doesNotMatch(app,/id="team-form"/);assert.match(teamCss,/\.staff-permission-dialog,\.staff-create-dialog\{max-width:720px\}/);assert.match(teamCss,/\.staff-permissions-dialog \.permission-grid\{grid-template-columns:repeat\(2/);assert.match(teamCss,/\.staff-create-dialog/);
});

test('MESA-027 criação e edição de promoção usam modal com campos condicionais e dias claros',async()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),editor=await readFile(new URL('../public/features/menu/editor.js',import.meta.url),'utf8'),menuUi=app+editor,css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8'),menuRoutes=await readFile(new URL('../src/features/menu/staff-routes.mjs',import.meta.url),'utf8');
  assert.match(menuUi,/data-promo-add/);assert.match(menuUi,/function showPromotionEditor/);assert.match(menuUi,/function showPromotionProductPicker/);assert.match(menuUi,/data-promotion-form/);assert.match(menuUi,/data-promotion-benefit/);assert.match(menuUi,/data-promotion-discount/);assert.match(menuUi,/data-promotion-product-add/);assert.match(menuUi,/data-promotion-product-remove/);assert.match(menuUi,/data-promotion-picker-search/);assert.match(menuUi,/festival_eligible/);assert.match(menuUi,/name="startsOn" type="date"[^>]*required/);assert.match(menuUi,/name="endsOn" type="date"/);assert.match(menuUi,/name="days" value="\$\{index\}"/);assert.match(menuUi,/productIds=\[\.\.\.selectedProducts\]/);assert.doesNotMatch(menuUi,/Dias \(separe por vírgula/);assert.match(menuRoutes,/festival_eligible=1/);assert.match(css,/\.promotion-editor-dialog/);assert.match(css,/\.promotion-days-grid/);assert.match(css,/\.promotion-selected-product/);assert.match(css,/\.promotion-product-picker-dialog/);
});

test('MESA-029 criação e edição de produto usam o mesmo modal do catálogo',async()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),editor=await readFile(new URL('../public/features/menu/editor.js',import.meta.url),'utf8'),menuUi=app+editor,css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(menuUi,/data-product-add/);assert.match(menuUi,/data-product-edit/);assert.match(editor,/function showProductEditor\(data,productId=null\)/);assert.match(menuUi,/data-product-form/);assert.match(menuUi,/method:product\?'PATCH':'POST'/);assert.match(menuUi,/data-product-close/);assert.match(menuUi,/name="image" type="file"/);assert.doesNotMatch(menuUi,/id="product-form"/);assert.doesNotMatch(menuUi,/data-product-image/);assert.match(css,/\.product-editor-dialog \.dialog-card/);
});

test('demo reset restores reserved tabs without changing the clean tab',async()=>{
  const reset=spawnSync(process.execPath,['scripts/reset-demo.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,MESAFLOW_DB:join(temp,'test.sqlite')},encoding:'utf8'});
  assert.equal(reset.status,0,reset.stderr);assert.match(reset.stdout,/KOI-D01\/02\/03/);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});
  assert.equal(state.data.tabs.filter(tab=>/^KOI-D0[123]$/.test(tab.code)).length,3);
  assert.equal(state.data.promotions.filter(p=>p.name==='Festival: 2 temakis de salmão por pessoa').length,1);
  for(const status of ['new','preparing','ready'])assert.ok(state.data.orders.some(order=>order.status===status));
  assert.ok(state.data.calls.some(call=>call.tab_code==='KOI-D02'&&call.status==='open'));
  assert.equal((await request(await publicTabPath('KOI-101'))).data.orders.length,0);
});

test('migration adiciona tokens privados a mesas e comandas legadas sem perder dados',async()=>{
  const legacyPath=join(temp,'legacy-tables.sqlite'),legacy=new DatabaseSync(legacyPath);
  legacy.exec(`CREATE TABLE restaurants (id INTEGER PRIMARY KEY,slug TEXT NOT NULL UNIQUE,name TEXT NOT NULL,logo_url TEXT NOT NULL DEFAULT '',primary_color TEXT NOT NULL DEFAULT '#c59b55',accent_color TEXT NOT NULL DEFAULT '#f1d7a0',currency TEXT NOT NULL DEFAULT 'BRL');
    CREATE TABLE dining_tables (id INTEGER PRIMARY KEY,restaurant_id INTEGER NOT NULL,number INTEGER NOT NULL,area TEXT NOT NULL DEFAULT 'Salão',active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE tabs (id INTEGER PRIMARY KEY,restaurant_id INTEGER NOT NULL,table_id INTEGER NOT NULL,code TEXT NOT NULL UNIQUE,label TEXT NOT NULL DEFAULT '',festival_guests INTEGER NOT NULL DEFAULT 0,opened_by INTEGER,status TEXT NOT NULL DEFAULT 'open',opened_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,closed_at TEXT);
    INSERT INTO restaurants(id,slug,name) VALUES (1,'legacy-sushi','Legacy Sushi');
    INSERT INTO dining_tables(id,restaurant_id,number,area) VALUES (7,1,12,'Deck');
    INSERT INTO tabs(id,restaurant_id,table_id,code,label) VALUES (9,1,7,'OLD-12','Comanda antiga');`);legacy.close();
  const migrated=spawnSync(process.execPath,['--input-type=module','-e',"import('./src/db.mjs').then(({db})=>db.close())"],{cwd:new URL('..',import.meta.url),env:{...process.env,MESAFLOW_DB:legacyPath},encoding:'utf8'});assert.equal(migrated.status,0,migrated.stderr);
  const db=new DatabaseSync(legacyPath,{readOnly:true});try{const table=db.prepare('SELECT * FROM dining_tables WHERE id=7').get(),tab=db.prepare('SELECT * FROM tabs WHERE id=9').get();assert.ok(table.table_token);assert.ok(tab.customer_token);assert.match(tab.customer_access_code,/^[2-9A-HJ-NP-Z]{8}$/);assert.equal(tab.code,'OLD-12');assert.equal(tab.label,'Comanda antiga');}finally{db.close();}
});

test('migration adiciona identificacao e nome de promocao a itens existentes',async()=>{
  const legacyPath=join(temp,'legacy.sqlite'),legacy=new DatabaseSync(legacyPath);
  legacy.exec(`CREATE TABLE order_items (
    id INTEGER PRIMARY KEY, restaurant_id INTEGER NOT NULL, order_id INTEGER NOT NULL, product_id INTEGER NOT NULL,
    product_name TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity > 0), options_json TEXT NOT NULL DEFAULT '[]',
    note TEXT NOT NULL DEFAULT '', unit_price_cents INTEGER NOT NULL, promo_free_quantity INTEGER NOT NULL DEFAULT 0
  )`);legacy.close();
  const migrated=spawnSync(process.execPath,['--input-type=module','-e',"import('./src/db.mjs').then(({db})=>db.close())"],{cwd:new URL('..',import.meta.url),env:{...process.env,MESAFLOW_DB:legacyPath},encoding:'utf8'});
  assert.equal(migrated.status,0,migrated.stderr);const db=new DatabaseSync(legacyPath,{readOnly:true});
  try{const columns=db.prepare('PRAGMA table_info(order_items)').all().map(column=>column.name),tableColumns=db.prepare('PRAGMA table_info(dining_tables)').all().map(column=>column.name),tabColumns=db.prepare('PRAGMA table_info(tabs)').all().map(column=>column.name);assert.ok(columns.includes('promotion_id'));assert.ok(columns.includes('promotion_name'));assert.ok(tableColumns.includes('table_token'));assert.ok(tabColumns.includes('customer_access_code'));assert.ok(tabColumns.includes('customer_code_required'));assert.ok(db.prepare('SELECT COUNT(*) AS n FROM dining_tables WHERE table_token IS NULL').get().n===0);}finally{db.close();}
});

test('QR de mesa cria uma comanda no primeiro acesso e reutiliza a ativa',async()=>{
  const created=await request('/api/restaurants/koi-sushi/staff/tables',{method:'POST',cookie:managerCookie,body:{number:99}});assert.equal(created.response.status,201);
  const table=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data.tables.find(item=>item.id===created.data.id);assert.ok(table.table_token);
  const qrPath=`/api/restaurants/koi-sushi/staff/tables/${table.id}/qr.svg`,qr=await fetch(base+qrPath,{headers:{cookie:managerCookie}});assert.equal(qr.status,200);assert.match(qr.headers.get('content-type'),/image\/svg\+xml/);const qrTarget=new URL(qr.headers.get('x-qr-target'));assert.equal(qrTarget.pathname,`/r/koi-sushi/mesa-fixa/${table.table_token}`);assert.equal(qrTarget.port,String(testPort));assert.notEqual(qrTarget.hostname,'127.0.0.1');assert.notEqual(qrTarget.hostname,'localhost');const firstSvg=await qr.text();
  const entryPath=`/api/public/koi-sushi/table/${table.table_token}`;
  const scans=await Promise.all(Array.from({length:5},()=>request(entryPath)));assert.ok(scans.every(result=>result.data.state==='ready'));assert.equal(new Set(scans.map(result=>result.data.customerToken)).size,1);
  let state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;let openTabs=state.tabs.filter(tab=>tab.table_id===table.id&&tab.status==='open');assert.equal(openTabs.length,1);const firstTab=openTabs[0];assert.equal(scans[0].data.customerToken,firstTab.customer_token);assert.equal((await request(`/api/public/koi-sushi/tab/${firstTab.customer_token}`)).response.status,200);
  let arrivals=state.arrivals.filter(arrival=>arrival.tab_id===firstTab.id);assert.equal(arrivals.length,1);assert.equal(arrivals[0].status,'open');
  await request(`/api/restaurants/koi-sushi/staff/arrivals/${arrivals[0].id}/done`,{method:'PATCH',cookie:managerCookie});state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;assert.equal(state.arrivals.some(arrival=>arrival.tab_id===firstTab.id),false);
  const second=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:table.id,label:'Outro grupo'}});assert.equal(second.response.status,201);const secondQr=await request(entryPath);state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;const secondTab=state.tabs.find(tab=>tab.id===second.data.id);assert.equal(secondQr.data.state,'choose');assert.equal(secondQr.data.tabs.length,2);assert.equal(JSON.stringify(secondQr.data).includes('customer_token'),false);const selected=await request(`${entryPath}/resolve`,{method:'POST',body:{tabId:secondTab.id}});assert.equal(selected.data.customerToken,secondTab.customer_token);assert.equal(state.arrivals.some(arrival=>arrival.tab_id===secondTab.id),false);
  const secondMenu=await request(`/api/public/koi-sushi/tab/${secondTab.customer_token}`),product=secondMenu.data.products.find(item=>item.kind==='menu'&&item.available);await request(`/api/public/koi-sushi/tab/${secondTab.customer_token}/orders`,{method:'POST',body:{items:[{productId:product.id,quantity:1,options:[],note:''}]}});state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;assert.equal(state.arrivals.some(arrival=>arrival.tab_id===secondTab.id),false);
  const oldToken=secondTab.customer_token;await request('/api/restaurants/koi-sushi/staff/tab',{method:'PATCH',cookie:managerCookie,body:{id:secondTab.id,status:'closed'}});await request('/api/restaurants/koi-sushi/staff/tab',{method:'PATCH',cookie:managerCookie,body:{id:secondTab.id,status:'open'}});state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;const reopened=state.tabs.find(tab=>tab.id===secondTab.id);assert.notEqual(reopened.customer_token,oldToken);assert.equal(reopened.customer_code_required,0);const reopenedEntry=await request(entryPath);assert.equal(reopenedEntry.data.state,'choose');const resolvedReopened=await request(`${entryPath}/resolve`,{method:'POST',body:{tabId:reopened.id}});assert.equal(resolvedReopened.data.customerToken,reopened.customer_token);assert.equal((await request(`/api/public/koi-sushi/tab/${oldToken}`)).response.status,404);
  const afterChange=await fetch(base+qrPath,{headers:{cookie:managerCookie}});assert.equal(await afterChange.text(),firstSvg);const denied=await fetch(base+qrPath);assert.equal(denied.status,401);
});

test('antigo QR por comanda deixa de ser gerado e QR de mesa exige equipe',async()=>{
  const response=await fetch(`${base}/api/restaurants/koi-sushi/staff/tabs/KOI-101/qr.svg`,{headers:{cookie:managerCookie}});
  assert.equal(response.status,404);
  const denied=await fetch(`${base}/api/restaurants/koi-sushi/staff/tables/1/qr.svg`);assert.equal(denied.status,401);
});

test('gerente atualiza foto de produto e cliente recebe WebP no escopo do restaurante',async()=>{
  const menu=await request(await publicTabPath('KOI-101')),product=menu.data.products.find(p=>p.name==='Hot roll');
  assert.match(product.imageUrl,/^\/images\/products\/hot-roll\.jpg$/);
  const form=new FormData();form.append('image',new Blob([await readFile(new URL('../public/images/products/uramaki-salmon.jpg',import.meta.url))],{type:'image/jpeg'}),'foto.jpg');
  const upload=await fetch(`${base}/api/restaurants/koi-sushi/staff/products/${product.id}/image`,{method:'POST',headers:{cookie:managerCookie},body:form});
  assert.equal(upload.status,200);const uploaded=await upload.json();assert.match(uploaded.imageUrl,/^\/api\/public\/koi-sushi\/products\/\d+\/image$/);
  const photo=await fetch(`${base}${uploaded.imageUrl}`);assert.equal(photo.status,200);assert.match(photo.headers.get('content-type'),/image\/webp/);assert.ok((await photo.arrayBuffer()).byteLength>1000);
  const refreshed=await request(await publicTabPath('KOI-101'));assert.equal(refreshed.data.products.find(p=>p.id===product.id).imageUrl,uploaded.imageUrl);
  const garcom=await login('garcom'),denied=await fetch(`${base}/api/restaurants/koi-sushi/staff/products/${product.id}/image`,{method:'POST',headers:{cookie:garcom},body:form});assert.equal(denied.status,403);
});

test('pedido do cliente, festival e benefício promocional chegam à cozinha',async()=>{
  const {data:created}=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:1,label:'Teste festival'}});assert.ok(created.code);
  const guestPath=await publicTabPath(created.code);const {data:menu}=await request(guestPath);const festival=menu.products.find(p=>p.kind==='festival');const temaki=menu.products.find(p=>p.name==='Temaki salmão');
  const today=new Date().getDay(),startsOn=new Date().toISOString().slice(0,10),ineligible=menu.products.find(p=>p.name==='Hot roll');const blockedPromotion=await request('/api/restaurants/koi-sushi/staff/promotions',{method:'POST',cookie:managerCookie,body:{name:'Benefício inválido',kind:'festival_benefit',days:[today],startTime:'00:00',endTime:'23:59',startsOn,benefitPerGuest:2,productIds:[ineligible.id]}});assert.equal(blockedPromotion.response.status,400);const promo=await request('/api/restaurants/koi-sushi/staff/promotions',{method:'POST',cookie:managerCookie,body:{name:'Benefício de teste',kind:'festival_benefit',days:[today],startTime:'00:00',endTime:'23:59',startsOn,benefitPerGuest:2,productIds:[temaki.id]}});assert.equal(promo.response.status,201);
  const edited=await request(`/api/restaurants/koi-sushi/staff/promotions/${promo.data.id}`,{method:'PATCH',cookie:managerCookie,body:{name:'Beneficio revisado',kind:'festival_benefit',days:[today],startTime:'00:00',endTime:'23:59',startsOn,benefitPerGuest:2,productIds:[temaki.id]}});assert.equal(edited.response.status,200);
  const estimate=await request(`${guestPath}/estimate`,{method:'POST',body:{items:[{productId:festival.id,quantity:2},{productId:temaki.id,quantity:5,options:[{group:'Arroz',value:'Sem arroz'}]}]}});assert.equal(estimate.response.status,200);assert.equal(estimate.data.festivalGuests,2);assert.equal(estimate.data.items.find(i=>i.productId===temaki.id).freeQuantity,4);assert.equal(estimate.data.items.find(i=>i.productId===temaki.id).lineTotalCents,3290);assert.equal((await request(guestPath)).data.orders.length,0);
  const placed=await request(`${guestPath}/orders`,{method:'POST',body:{items:[{productId:festival.id,quantity:2},{productId:temaki.id,quantity:5,options:[{group:'Arroz',value:'Sem arroz'}],note:'Pouco arroz'}]}});assert.equal(placed.response.status,201);
  const order=placed.data.orders[0];assert.equal(order.status,'new');const item=order.items.find(i=>i.name==='Temaki salmão');assert.equal(item.promoFreeQuantity,4);assert.equal(item.quantity,5);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:kitchenCookie});assert.ok(state.data.orders.some(o=>o.id===placed.data.orderId));
  const updated=await request(`/api/restaurants/koi-sushi/staff/orders/${placed.data.orderId}`,{method:'PATCH',cookie:kitchenCookie,body:{status:'preparing'}});assert.equal(updated.response.status,200);
  const refreshed=await request(guestPath);assert.equal(refreshed.data.orders.find(o=>o.id===placed.data.orderId).status,'preparing');
});

test('garçom lança pedido na comanda e gerente administra equipe e marca',async()=>{
  const {data:tab}=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:2,label:'Comanda do garçom'}});
  const garcom=await login('garcom'),menu=await request(await publicTabPath(tab.code)),hot=menu.data.products.find(p=>p.name==='Hot roll');
  const placed=await request('/api/restaurants/koi-sushi/staff/orders',{method:'POST',cookie:garcom,body:{tabId:tab.id,items:[{productId:hot.id,quantity:1,note:'Cortar ao meio'}]}});
  assert.equal(placed.response.status,201);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:kitchenCookie});assert.equal(state.data.orders.find(o=>o.id===placed.data.orderId).source,'server');
  await createStaff('novo-garcom','Novo garçom','server');
  const brand=await request('/api/restaurants/koi-sushi/staff/brand',{method:'PATCH',cookie:managerCookie,body:{name:'Koi Sushi Centro',primaryColor:'#d4ae70',logoUrl:''}});assert.equal(brand.response.status,200);const brandedState=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});assert.equal(brandedState.data.restaurant.primary_color,'#d4ae70');
  assert.ok(await login('novo-garcom'));
});

test('promocao de preco mostra o novo valor ao cliente',async()=>{
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),product=state.data.products.find(p=>p.name==='Hot roll');
  const today=new Date().getDay(),startsOn=new Date().toISOString().slice(0,10);
  const missingDate=await request('/api/restaurants/koi-sushi/staff/promotions',{method:'POST',cookie:managerCookie,body:{name:'Sem data',kind:'discount',days:[today],startTime:'00:00',endTime:'23:59',discountPriceCents:1990,productIds:[product.id]}});assert.equal(missingDate.response.status,400);
  const result=await request('/api/restaurants/koi-sushi/staff/promotions',{method:'POST',cookie:managerCookie,body:{name:'Preco de hoje',kind:'discount',days:[today],startTime:'00:00',endTime:'23:59',startsOn,discountPriceCents:1990,productIds:[product.id]}});assert.equal(result.response.status,201);
  const customer=await request(await publicTabPath('KOI-101')),promo=customer.data.promotions.find(p=>p.id===result.data.id);assert.equal(promo.prices[product.id],1990);
  const futureDate=new Date(Date.now()+86_400_000).toISOString().slice(0,10),future=await request('/api/restaurants/koi-sushi/staff/promotions',{method:'POST',cookie:managerCookie,body:{name:'Preco futuro',kind:'discount',days:[],startTime:'00:00',endTime:'23:59',startsOn:futureDate,discountPriceCents:1800,productIds:[product.id]}});assert.equal(future.response.status,201);
  const futureMenu=await request(await publicTabPath('KOI-101'));assert.equal(futureMenu.data.promotions.some(p=>p.id===future.data.id),false);
});

test('promocao vigente atualiza pedidos de comandas abertas e preserva as encerradas',async()=>{
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),activeBenefits=state.data.promotions.filter(p=>p.kind==='festival_benefit'&&p.active);
  assert.ok(activeBenefits.length);for(const promo of activeBenefits)await request(`/api/restaurants/koi-sushi/staff/promotions/${promo.id}/toggle`,{method:'PATCH',cookie:managerCookie});
  const temaki=state.data.products.find(p=>p.name==='Temaki salmão'),festival=state.data.products.find(p=>p.name==='Festival adulto');
  const openTab=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:5,label:'Desconto retroativo aberto'}});
  const oldOrder=await request(await publicTabPath(openTab.data.code,'/orders'),{method:'POST',body:{items:[{productId:festival.id,quantity:1},{productId:temaki.id,quantity:3}]}});assert.equal(oldOrder.response.status,201);
  const closedTab=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:6,label:'Desconto retroativo fechado'}});
  const closedOrder=await request(await publicTabPath(closedTab.data.code,'/orders'),{method:'POST',body:{items:[{productId:festival.id,quantity:1},{productId:temaki.id,quantity:3}]}});assert.equal(closedOrder.response.status,201);
  await request('/api/restaurants/koi-sushi/staff/tab',{method:'PATCH',cookie:managerCookie,body:{id:closedTab.data.id,status:'closed'}});
  const startsOn=new Date().toISOString().slice(0,10),created=await request('/api/restaurants/koi-sushi/staff/promotions',{method:'POST',cookie:managerCookie,body:{name:'Festival retroativo',kind:'festival_benefit',days:[],startTime:'00:00',endTime:'23:59',startsOn,benefitPerGuest:2,productIds:[temaki.id]}});
  assert.equal(created.response.status,201);assert.equal(created.data.recalculatedItems,1,JSON.stringify(created.data));
  const guest=await request(await publicTabPath(openTab.data.code)),guestItem=guest.data.orders[0].items.find(i=>i.productId===temaki.id);
  assert.equal(guestItem.promoFreeQuantity,2);assert.equal(guestItem.promotionName,'Festival retroativo');
  const closedState=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),closedItem=closedState.data.orders.find(o=>o.id===closedOrder.data.orderId).items.find(i=>i.productId===temaki.id);
  assert.equal(closedItem.promoFreeQuantity,0);assert.equal(closedItem.promotionName,'');
  const inspect=new DatabaseSync(join(temp,'test.sqlite'),{readOnly:true});
  try{const audit=inspect.prepare("SELECT COUNT(*) AS count FROM order_history WHERE order_id=? AND action='promotion_applied'").get(oldOrder.data.orderId);assert.equal(audit.count,1);}finally{inspect.close();}
});

test('painel autenticado recebe chamados e atualizacoes em tempo real por SSE',async()=>{
  const serverCookie=await login('garcom'),anonymous=await fetch(`${base}/api/restaurants/koi-sushi/staff/events`),denied=await fetch(`${base}/api/restaurants/koi-sushi/staff/events`,{headers:{cookie:kitchenCookie}});
  assert.equal(anonymous.status,401);
  assert.equal(denied.status,200);await denied.body.cancel();
  const stream=await fetch(`${base}/api/restaurants/koi-sushi/staff/events`,{headers:{cookie:serverCookie,accept:'text/event-stream'}});
  assert.equal(stream.status,200);assert.match(stream.headers.get('content-type'),/text\/event-stream/);
  const reader=stream.body.getReader(),decoder=new TextDecoder();let buffer='';
  const readUntil=async(expected)=>{let timer;try{return await Promise.race([ (async()=>{while(!buffer.includes(expected)){const item=await reader.read();if(item.done)throw new Error('Stream SSE encerrado inesperadamente');buffer+=decoder.decode(item.value,{stream:true});}const result=buffer;buffer=buffer.slice(buffer.indexOf(expected)+expected.length);return result;})(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`Evento SSE ausente: ${expected}`)),1500);})]);}finally{clearTimeout(timer);}};
  try{
    await readUntil('event: ready');
    const tab=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:4,label:'Chamada em tempo real'}});
    const opened=await request(await publicTabPath(tab.data.code,'/calls'),{method:'POST',body:{message:'Preciso de atendimento'}});assert.equal(opened.response.status,201);
    assert.match(await readUntil('event: calls_changed'),/data: \{\}/);
    const claimed=await request(`/api/restaurants/koi-sushi/staff/calls/${opened.data.id}/claim`,{method:'PATCH',cookie:serverCookie});assert.equal(claimed.response.status,200);
    assert.match(await readUntil('event: calls_changed'),/data: \{\}/);
  }finally{await reader.cancel();}
});

test('pedido e mudanca de preparo sincronizam cozinha e cliente por SSE',async()=>{
  const tab=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:8,label:'Pedido em tempo real'}}),menu=await request(await publicTabPath(tab.data.code)),product=menu.data.products.find(item=>item.kind==='menu'),customerPath=await publicTabPath(tab.data.code),customerEvents=await fetch(`${base}${customerPath}/events`),kitchenEvents=await fetch(`${base}/api/restaurants/koi-sushi/staff/events`,{headers:{cookie:kitchenCookie,accept:'text/event-stream'}});
  assert.equal(customerEvents.status,200);assert.equal(kitchenEvents.status,200);
  const makeReader=response=>{const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';return {reader,read:async expected=>{let timer;try{return await Promise.race([(async()=>{while(!buffer.includes(expected)){const next=await reader.read();if(next.done)throw new Error('Stream SSE encerrado');buffer+=decoder.decode(next.value,{stream:true});}const result=buffer;buffer=buffer.slice(buffer.indexOf(expected)+expected.length);return result;})(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`Evento SSE ausente: ${expected}`)),1500);})]);}finally{clearTimeout(timer);}}};};
  const customer=makeReader(customerEvents),kitchen=makeReader(kitchenEvents);
  try{
    await customer.read('event: ready');await kitchen.read('event: ready');
    const placed=await request(`${customerPath}/orders`,{method:'POST',body:{items:[{productId:product.id,quantity:1}]}});assert.equal(placed.response.status,201);await customer.read('event: orders_changed');await kitchen.read('event: orders_changed');
    const updated=await request(`/api/restaurants/koi-sushi/staff/orders/${placed.data.orderId}`,{method:'PATCH',cookie:kitchenCookie,body:{status:'preparing'}});assert.equal(updated.response.status,200);await customer.read('event: orders_changed');await kitchen.read('event: orders_changed');
    assert.equal((await request(customerPath)).data.orders.find(order=>order.id===placed.data.orderId).status,'preparing');
  }finally{await customer.reader.cancel();await kitchen.reader.cancel();}
});

test('cliente recebe estado do chamado e SSE ate a conclusao da equipe',async()=>{
  const first=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:7,label:'Cliente com chamado'}}),second=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:8,label:'Outra mesa'}});
  const firstPath=await publicTabPath(first.data.code),secondPath=await publicTabPath(second.data.code);
  const initial=await request(`${firstPath}/calls`),other=await request(`${secondPath}/calls`);assert.equal(initial.data.call,null);assert.equal(other.data.call,null);
  const stream=await fetch(`${base}${firstPath}/events`);assert.equal(stream.status,200);assert.match(stream.headers.get('content-type'),/text\/event-stream/);
  const reader=stream.body.getReader(),decoder=new TextDecoder();let buffer='';
  const readUntil=async expected=>{let timer;try{return await Promise.race([(async()=>{while(!buffer.includes(expected)){const item=await reader.read();if(item.done)throw new Error('Stream de cliente encerrado');buffer+=decoder.decode(item.value,{stream:true});}const result=buffer;buffer=buffer.slice(buffer.indexOf(expected)+expected.length);return result;})(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`Evento de cliente ausente: ${expected}`)),1500);})]);}finally{clearTimeout(timer);}};
  try{
    await readUntil('event: ready');
    const opened=await request(`${firstPath}/calls`,{method:'POST',body:JSON.stringify({message:'Atendimento, por favor'})});assert.equal(opened.response.status,201);await readUntil('event: call_changed');
    assert.equal((await request(firstPath)).data.call.status,'open');assert.equal((await request(`${firstPath}/calls`)).data.call.status,'open');const duplicate=await request(`${firstPath}/calls`,{method:'POST',body:JSON.stringify({message:'Atendimento, por favor'})});assert.equal(duplicate.response.status,200);assert.equal(duplicate.data.id,opened.data.id);assert.equal((await request(`${secondPath}/calls`)).data.call,null);
    const claimed=await request(`/api/restaurants/koi-sushi/staff/calls/${opened.data.id}/claim`,{method:'PATCH',cookie:managerCookie});assert.equal(claimed.response.status,200);await readUntil('event: call_changed');assert.equal((await request(`${firstPath}/calls`)).data.call.status,'claimed');
    const done=await request(`/api/restaurants/koi-sushi/staff/calls/${opened.data.id}/done`,{method:'PATCH',cookie:managerCookie});assert.equal(done.response.status,200);await readUntil('event: call_changed');assert.equal((await request(`${firstPath}/calls`)).data.call,null);
  }finally{await reader.cancel();}
});

test('botao do chamado anima estados ativo e enviado com suporte a movimento reduzido',async()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(app,/syncCustomerCall/);assert.match(app,/call_changed/);assert.match(app,/Chamado enviado/);
  assert.match(css,/@keyframes call-pulse/);assert.match(css,/prefers-reduced-motion:reduce/);
});

test('chamado aparece na fila e pode ser assumido pela equipe',async()=>{
  const opened=await request(await publicTabPath('KOI-101','/calls'),{method:'POST',body:{message:'Tirar uma dúvida'}});assert.equal(opened.response.status,201);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});assert.ok(state.data.calls.some(c=>c.id===opened.data.id));
  const claimed=await request(`/api/restaurants/koi-sushi/staff/calls/${opened.data.id}/claim`,{method:'PATCH',cookie:managerCookie});assert.equal(claimed.response.status,200);
});

test('cartao de chamado oferece lancamento e consulta da comanda vinculada',async()=>{
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),product=state.data.products.find(p=>p.kind==='menu');
  const tab=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:8,label:'Atalho no chamado'}});
  const order=await request(await publicTabPath(tab.data.code,'/orders'),{method:'POST',body:{items:[{productId:product.id,quantity:2,note:'Sem cebolinha'}]}});assert.equal(order.response.status,201);
  const opened=await request(await publicTabPath(tab.data.code,'/calls'),{method:'POST',body:{message:'Adicionar outro item'}});assert.equal(opened.response.status,201);
  const staff=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),call=staff.data.calls.find(item=>item.id===opened.data.id);
  assert.equal(call.tab_id,tab.data.id);assert.ok(staff.data.orders.some(item=>item.tab_code===tab.data.code&&item.items.some(line=>line.productId===product.id)));
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),service=await readFile(new URL('../public/features/service/views.js',import.meta.url),'utf8');
  assert.match(service,/c\.status==='claimed'&&tab\?\.status==='open'&&data\.currentUser\.permissions\.placeOrders\?`<button class="button small" data-call-order=/);assert.match(service,/data-call-tab="\$\{c\.tab_id\}"/);assert.match(app,/function showCallTab\(/);assert.match(app,/showStaffOrder\(d,Number\(b\.dataset\.callOrder\)\)/);
});

test('cozinha atualiza estados e lancamento por atendente usa categorias e busca',async()=>{
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),product=state.data.products.find(item=>item.kind==='menu'),tab=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:7,label:'Fluxo cozinha'}});
  const placed=await request('/api/restaurants/koi-sushi/staff/orders',{method:'POST',cookie:managerCookie,body:{tabId:tab.data.id,items:[{productId:product.id,quantity:1}]}});assert.equal(placed.response.status,201);
  const initialKitchenState=await request('/api/restaurants/koi-sushi/staff/state',{cookie:kitchenCookie}),initialOrder=initialKitchenState.data.orders.find(order=>order.id===placed.data.orderId);assert.ok(initialOrder?.updated_at);assert.ok(Number.isFinite(Date.parse(initialKitchenState.response.headers.get('date'))));
  const timerDb=new DatabaseSync(join(temp,'test.sqlite'));
  try{for(const status of ['preparing','ready']){timerDb.prepare('UPDATE orders SET updated_at=? WHERE id=?').run('2000-01-01 00:00:00',placed.data.orderId);const update=await request(`/api/restaurants/koi-sushi/staff/orders/${placed.data.orderId}`,{method:'PATCH',cookie:kitchenCookie,body:{status}});assert.equal(update.response.status,200);const currentOrder=timerDb.prepare('SELECT status,updated_at FROM orders WHERE id=?').get(placed.data.orderId);assert.equal(currentOrder?.status,status);assert.notEqual(currentOrder?.updated_at,'2000-01-01 00:00:00');}timerDb.prepare('UPDATE orders SET updated_at=? WHERE id=?').run('2000-01-01 00:00:00',placed.data.orderId);const delivered=await request(`/api/restaurants/koi-sushi/staff/orders/${placed.data.orderId}`,{method:'PATCH',cookie:managerCookie,body:{status:'served'}});assert.equal(delivered.response.status,200);const currentOrder=timerDb.prepare('SELECT status,updated_at FROM orders WHERE id=?').get(placed.data.orderId);assert.equal(currentOrder?.status,'served');assert.notEqual(currentOrder?.updated_at,'2000-01-01 00:00:00');}finally{timerDb.close();}
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),kitchen=await readFile(new URL('../public/features/kitchen/index.js',import.meta.url),'utf8'),css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8'),kitchenCss=await readFile(new URL('../public/features/kitchen/kitchen.css',import.meta.url),'utf8');
  assert.match(kitchen,/function renderKitchen\(d\)[\s\S]*?bindStaff\(d\)/);assert.match(kitchen,/data-kitchen-state-start/);assert.match(app,/response\.headers\.get\('date'\)/);assert.match(kitchen,/startKitchenElapsedTimer\(\)/);assert.match(app,/createKitchenFeature/);assert.match(app,/data-order-search/);assert.match(app,/data-categories-toggle="open"/);assert.match(app,/data-categories-toggle="close"/);assert.match(app,/data-order-category/);assert.match(kitchenCss,/\.kitchen-order-elapsed/);assert.match(css,/\.staff-order-category/);assert.match(css,/\.call-button\.is-active\{box-shadow:/);
});

test('recomendacao de agrupamento da cozinha passa pela fila da gerencia',async()=>{
  const state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data,product=state.products.find(item=>item.kind==='menu');
  assert.equal((await request(`/api/restaurants/koi-sushi/staff/kitchen-grouping/products/${product.id}`,{method:'PATCH',cookie:managerCookie,body:{enabled:false}})).response.status,200);
  const proposed=await request('/api/restaurants/koi-sushi/staff/kitchen-grouping/recommendations',{method:'POST',cookie:kitchenCookie,body:{productId:product.id,enabled:true,reason:'A base permite preparar varias unidades juntas.'}});
  assert.equal(proposed.response.status,201);
  const pending=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data.kitchenGrouping.recommendations.find(item=>item.id===proposed.data.id);
  assert.equal(pending.requestedEnabled,true);assert.equal(pending.reason,'A base permite preparar varias unidades juntas.');
  assert.equal((await request(`/api/restaurants/koi-sushi/staff/kitchen-grouping/recommendations/${proposed.data.id}`,{method:'PATCH',cookie:managerCookie,body:{decision:'approved'}})).response.status,200);
  assert.ok((await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data.kitchenGrouping.eligibleProductIds.includes(product.id));
});

test('MESA-042 separa confirmar entrega de avancar preparo e protege API/fechamento',async()=>{
  const managerState=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data,server=await request('/api/restaurants/koi-sushi/staff/state',{cookie:staffCookies.get('garcom')}),kitchen=await request('/api/restaurants/koi-sushi/staff/state',{cookie:kitchenCookie});
  assert.equal(server.data.currentUser.permissions.markOrdersServed,true);assert.equal(kitchen.data.currentUser.permissions.markOrdersServed,false);assert.equal(managerState.currentUser.permissions.markOrdersServed,true);
  const product=managerState.products.find(item=>item.kind==='menu'),tab=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:7,label:'MESA-042 entrega'}}),placed=await request('/api/restaurants/koi-sushi/staff/orders',{method:'POST',cookie:managerCookie,body:{tabId:tab.data.id,items:[{productId:product.id,quantity:1}]}}),orderId=placed.data.orderId;
  assert.equal((await request(`/api/restaurants/koi-sushi/staff/orders/${orderId}`,{method:'PATCH',cookie:kitchenCookie,body:{status:'preparing'}})).response.status,200);assert.equal((await request(`/api/restaurants/koi-sushi/staff/orders/${orderId}`,{method:'PATCH',cookie:kitchenCookie,body:{status:'ready'}})).response.status,200);assert.equal((await request(`/api/restaurants/koi-sushi/staff/orders/${orderId}`,{method:'PATCH',cookie:kitchenCookie,body:{status:'served'}})).response.status,403);
  assert.equal((await request(`/api/restaurants/koi-sushi/staff/orders/${orderId}`,{method:'PATCH',cookie:staffCookies.get('garcom'),body:{status:'served'}})).response.status,200);
  const broad=await createStaff('mesa042-broad','MESA-042 edição ampla','kitchen'),kitchenRole=managerState.roles.find(role=>role.role_key==='kitchen');assert.equal((await request(`/api/restaurants/koi-sushi/staff/users/${broad.id}`,{method:'PATCH',cookie:managerCookie,body:{roleId:kitchenRole.id,additionalPermissions:['updateOrderStatus']}})).response.status,200);const broadCookie=staffCookies.get('mesa042-broad'),secondTab=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:6,label:'MESA-042 grant amplo'}}),secondOrder=await request('/api/restaurants/koi-sushi/staff/orders',{method:'POST',cookie:managerCookie,body:{tabId:secondTab.data.id,items:[{productId:product.id,quantity:1}]}});assert.equal((await request(`/api/restaurants/koi-sushi/staff/orders/${secondOrder.data.orderId}`,{method:'PATCH',cookie:broadCookie,body:{status:'served'}})).response.status,403);
  const cashier=await createStaff('mesa042-cashier','MESA-042 fechamento','cashier'),cashierCookie=staffCookies.get('mesa042-cashier'),closeDenied=await request('/api/restaurants/koi-sushi/staff/tab-pending',{method:'POST',cookie:cashierCookie,body:{tabId:secondTab.data.id,orderId:secondOrder.data.orderId,action:'served'}});assert.equal(closeDenied.response.status,403);assert.equal((await request('/api/restaurants/koi-sushi/staff/tab-pending',{method:'POST',cookie:cashierCookie,body:{tabId:secondTab.data.id,orderId:secondOrder.data.orderId,action:'keep'}})).response.status,200);
  const cashierState=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data,managedCashier=cashierState.staff.find(member=>member.username==='mesa042-cashier'),cashierRole=cashierState.roles.find(role=>role.role_key==='cashier');assert.equal((await request(`/api/restaurants/koi-sushi/staff/users/${managedCashier.id}`,{method:'PATCH',cookie:managerCookie,body:{roleId:cashierRole.id,additionalPermissions:['markOrdersServed']}})).response.status,200);assert.equal((await request('/api/restaurants/koi-sushi/staff/tab-pending',{method:'POST',cookie:cashierCookie,body:{tabId:secondTab.data.id,orderId:secondOrder.data.orderId,action:'served'}})).response.status,200);
  const kitchenSource=await readFile(new URL('../public/features/kitchen/index.js',import.meta.url),'utf8'),app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),dbSource=await readFile(new URL('../src/db.mjs',import.meta.url),'utf8'),serverSource=await readFile(new URL('../src/server.mjs',import.meta.url),'utf8');assert.match(dbSource,/markOrdersServed:'Confirmar entrega de pedidos'/);assert.match(kitchenSource,/order\.status==='ready'&&permissions\.markOrdersServed/);assert.match(app,/canMarkServed\?`<button[^`]*data-review-action="served"/);assert.match(serverSource,/input\.status==='served'&&!can\(user,'markOrdersServed'\)/);assert.match(serverSource,/action==='served'&&!can\(user,'markOrdersServed'\)/);
});

test('historico gerencial preserva comandas separadas, horarios e consulta por mesa',async()=>{
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),products=state.data.products.filter(item=>item.kind==='menu'),first=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:6,label:'Primeiro atendimento'}}),second=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:6,label:'Segundo atendimento'}});
  const firstOrder=await request('/api/restaurants/koi-sushi/staff/orders',{method:'POST',cookie:managerCookie,body:{tabId:first.data.id,items:[{productId:products[0].id,quantity:1}]}}),secondOrder=await request('/api/restaurants/koi-sushi/staff/orders',{method:'POST',cookie:managerCookie,body:{tabId:second.data.id,items:[{productId:products[1].id,quantity:2}]}});
  assert.equal(firstOrder.response.status,201);assert.equal(secondOrder.response.status,201);
  await request('/api/restaurants/koi-sushi/staff/tab',{method:'PATCH',cookie:managerCookie,body:{id:first.data.id,status:'closed'}});
  let updated=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});const closed=updated.data.tabs.find(item=>item.id===first.data.id),open=updated.data.tabs.find(item=>item.id===second.data.id);
  assert.ok(closed.opened_at);assert.ok(closed.closed_at);assert.equal(open.closed_at,null);assert.notEqual(first.data.id,second.data.id);
  assert.ok(updated.data.orders.find(item=>item.id===firstOrder.data.orderId).items.some(item=>item.productId===products[0].id));assert.ok(updated.data.orders.find(item=>item.id===secondOrder.data.orderId).items.some(item=>item.productId===products[1].id));
  await request('/api/restaurants/koi-sushi/staff/tab',{method:'PATCH',cookie:managerCookie,body:{id:first.data.id,status:'open'}});updated=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});assert.ok(updated.data.tabs.find(item=>item.id===first.data.id).closed_at);
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8');assert.match(app,/data-tab-search/);assert.match(app,/data-tab-details/);assert.match(app,/function showCallTab\(data,tabId\)/);assert.match(app,/fmtDateTime\(tab\.opened_at\)/);assert.match(app,/Último encerramento/);
});

test('compositor do garcom usa controles de unidade e revisao com estimativa antes do envio',async()=>{
  const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8');
  assert.match(app,/data-add-config/);assert.match(app,/Adicionar ao pedido/);assert.match(app,/data-order-search=.*product\.name\+' '\+group\.name/);assert.match(app,/terms\.every\(term=>text\.includes\(term\)\)/);assert.match(app,/normalize\('NFD'\)/);assert.match(app,/data-cart-step="-1"/);assert.match(app,/data-cart-step="1"/);assert.match(app,/data-order-summary/);assert.match(app,/data-order-total/);assert.match(app,/data-send-order disabled/);assert.match(app,/\/estimate/);assert.match(css,/\.staff-order-stepper/);assert.match(css,/max-height:calc\(100dvh - 28px\)/);
});

test('pedido de garcom preserva o mesmo produto em configuracoes diferentes',async()=>{
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),product=state.data.products.find(item=>item.kind==='menu'&&item.options.some(group=>group.choices.length>1));assert.ok(product);const group=product.options.find(item=>item.choices.length>1),firstOptions=product.options.map(option=>({group:option.name,value:option.choices[0]})),secondOptions=product.options.map(option=>({group:option.name,value:option.name===group.name?option.choices[1]:option.choices[0]}));
  const tab=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:7,label:'Duas configurações'}}),placed=await request('/api/restaurants/koi-sushi/staff/orders',{method:'POST',cookie:managerCookie,body:{tabId:tab.data.id,items:[{productId:product.id,quantity:1,options:firstOptions,note:'Com tare'},{productId:product.id,quantity:1,options:secondOptions,note:'Com ponzu'}]}});assert.equal(placed.response.status,201);
  const refreshed=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),order=refreshed.data.orders.find(item=>item.id===placed.data.orderId),lines=order.items.filter(item=>item.productId===product.id);
  assert.equal(lines.length,2);assert.notDeepEqual(lines[0].options,lines[1].options);assert.deepEqual(lines.map(item=>item.note),['Com tare','Com ponzu']);
});

test('MESA-021 protege fechamento, transferência, caixa e resumo conjunto',async()=>{
  await createStaff('caixa-mesa021','Caixa MESA-021','cashier');const cashier=await login('caixa-mesa021');
  const a=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:1,label:'Mesa origem'}}),b=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:2,label:'Mesa ocupada'}});assert.equal(a.response.status,201);assert.equal(b.response.status,201);
  const state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data,product=state.products.find(p=>p.kind==='menu');for(const id of [a.data.id,b.data.id])await request('/api/restaurants/koi-sushi/staff/orders',{method:'POST',cookie:managerCookie,body:{tabId:id,items:[{productId:product.id,quantity:1,options:[],note:''}]}});
  const noMerge=await request('/api/restaurants/koi-sushi/staff/transfer-tab',{method:'POST',cookie:managerCookie,body:{tabId:a.data.id,tableId:2}});assert.equal(noMerge.response.status,409);const moved=await request('/api/restaurants/koi-sushi/staff/transfer-tab',{method:'POST',cookie:managerCookie,body:{tabId:a.data.id,tableId:2,confirmOccupied:true}});assert.equal(moved.response.status,200);
  const before=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data.orders.length,summary=await request('/api/restaurants/koi-sushi/staff/combined-summary',{method:'POST',cookie:cashier,body:{tabIds:[a.data.id,b.data.id]}});assert.equal(summary.response.status,200);assert.equal(summary.data.tabs.length,2);assert.ok(summary.data.totalCents>0);const after=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data.orders.length;assert.equal(after,before);
  const orders=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data.orders.filter(o=>[a.data.id,b.data.id].includes(o.tab_id)),cancelled=await request('/api/restaurants/koi-sushi/staff/tab-pending',{method:'POST',cookie:cashier,body:{tabId:a.data.id,orderId:orders.find(o=>o.tab_id===a.data.id).id,action:'cancelled',reason:'Cliente desistiu após revisão'}});assert.equal(cancelled.response.status,200);const denied=await request('/api/restaurants/koi-sushi/staff/tab-pending',{method:'POST',cookie:await login('garcom'),body:{tabId:b.data.id,orderId:orders.find(o=>o.tab_id===b.data.id).id,action:'served'}});assert.equal(denied.response.status,403);
  const activeOrders=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data.orders;assert.equal(activeOrders.some(o=>o.tab_id===a.data.id&&o.status==='cancelled'),false);
});


test('MESA-020 alterna modelos de QR, cria cartoes estaveis e atribui varios a mesa',async()=>{
  let state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;
  for(const tab of state.tabs.filter(item=>item.status==='open'))await request('/api/restaurants/koi-sushi/staff/tab',{method:'PATCH',cookie:managerCookie,body:{id:tab.id,status:'closed'}});
  const switched=await request('/api/restaurants/koi-sushi/staff/qr-settings',{method:'PATCH',cookie:managerCookie,body:{qrMode:'cards'}});assert.equal(switched.response.status,200);
  const deniedTable=await request('/api/public/koi-sushi/table/'+state.tables[0].table_token);assert.equal(deniedTable.response.status,409);
  const created=await request('/api/restaurants/koi-sushi/staff/cards',{method:'POST',cookie:managerCookie,body:{count:2,prefix:'Cartao'}});assert.equal(created.response.status,201);assert.equal(created.data.count,2);
  state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;const cards=state.cards.filter(card=>created.data.ids.includes(card.id));assert.equal(cards.length,2);assert.ok(cards.every(card=>!('token'in card)));
  const tokenFor=async card=>{const response=await fetch(base+`/api/restaurants/koi-sushi/staff/cards/${card.id}/qr.svg`,{headers:{cookie:managerCookie}});assert.equal(response.status,200);const target=response.headers.get('x-qr-target');assert.ok(target);return new URL(target).pathname.match(/cartao\/([^/]+)$/)[1];};
  const tokens=await Promise.all(cards.map(tokenFor));assert.notEqual(tokens[0],tokens[1]);const empty=await request(`/api/public/koi-sushi/card/${tokens[0]}`);assert.deepEqual(empty.data,{state:'unassigned'});const cardPage=await fetch(base+`/r/koi-sushi/cartao/${tokens[0]}`);assert.equal(cardPage.status,200);const resolved=await request('/api/restaurants/koi-sushi/staff/cards/resolve',{method:'POST',cookie:managerCookie,body:{token:tokens[0]}});assert.equal(resolved.response.status,200);assert.equal(resolved.data.card.id,cards[0].id);assert.equal(resolved.data.card.token,undefined);const invalidResolve=await request('/api/restaurants/koi-sushi/staff/cards/resolve',{method:'POST',cookie:managerCookie,body:{token:'invalid-token'}});assert.equal(invalidResolve.response.status,400);const kitchenResolve=await request('/api/restaurants/koi-sushi/staff/cards/resolve',{method:'POST',cookie:kitchenCookie,body:{token:tokens[0]}});assert.equal(kitchenResolve.response.status,403);
  const garcom=await login('garcom'),serverResolve=await request('/api/restaurants/koi-sushi/staff/cards/resolve',{method:'POST',cookie:garcom,body:{token:tokens[0]}});assert.equal(serverResolve.response.status,200);const tableId=state.tables[0].id,assigned=await request('/api/restaurants/koi-sushi/staff/cards/assign',{method:'POST',cookie:garcom,body:{tableId,cardIds:created.data.ids}});assert.equal(assigned.response.status,201);assert.equal(assigned.data.tabs.length,2);assert.notEqual(assigned.data.tabs[0].id,assigned.data.tabs[1].id);
  const scans=await Promise.all(tokens.map(token=>request(`/api/public/koi-sushi/card/${token}`)));assert.ok(scans.every(scan=>scan.response.status===200&&scan.data.state==='ready'));assert.notEqual(scans[0].data.customerToken,scans[1].data.customerToken);assert.equal((await request('/api/restaurants/koi-sushi/staff/cards/resolve',{method:'POST',cookie:managerCookie,body:{token:tokens[0]}})).response.status,409);
  const blockedMode=await request('/api/restaurants/koi-sushi/staff/qr-settings',{method:'PATCH',cookie:managerCookie,body:{qrMode:'table'}});assert.equal(blockedMode.response.status,409);
  for(const tab of assigned.data.tabs)await request('/api/restaurants/koi-sushi/staff/tab',{method:'PATCH',cookie:managerCookie,body:{id:tab.id,status:'closed'}});
  const released=await request(`/api/public/koi-sushi/card/${tokens[0]}`);assert.deepEqual(released.data,{state:'unassigned'});const activeDelete=await request(`/api/restaurants/koi-sushi/staff/cards/${created.data.ids[0]}`,{method:'DELETE',cookie:managerCookie});assert.equal(activeDelete.response.status,409);const disabled=await request(`/api/restaurants/koi-sushi/staff/cards/${created.data.ids[0]}/active`,{method:'PATCH',cookie:managerCookie,body:{active:false}});assert.equal(disabled.response.status,200);const archived=await request(`/api/restaurants/koi-sushi/staff/cards/${created.data.ids[0]}`,{method:'DELETE',cookie:managerCookie});assert.equal(archived.response.status,200);assert.equal((await request(`/api/public/koi-sushi/card/${tokens[0]}`)).response.status,404);assert.equal((await fetch(base+`/api/restaurants/koi-sushi/staff/cards/${created.data.ids[0]}/qr.svg`,{headers:{cookie:managerCookie}})).status,404);
  const inspect=new DatabaseSync(join(temp,'test.sqlite'),{readOnly:true});try{const rows=inspect.prepare('SELECT card_id,released_at,release_reason FROM physical_card_assignments ORDER BY id').all();assert.equal(rows.length,2);assert.ok(rows.every(row=>row.released_at&&row.release_reason==='tab_closed'));assert.ok(rows.some(row=>row.card_id===created.data.ids[0]));const stateAfterArchive=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;assert.ok(!stateAfterArchive.cards.some(card=>card.id===created.data.ids[0]));const inactiveResolve=await request('/api/restaurants/koi-sushi/staff/cards/resolve',{method:'POST',cookie:managerCookie,body:{token:tokens[0]}});assert.equal(inactiveResolve.response.status,404);}finally{inspect.close();}
  const switchedBack=await request('/api/restaurants/koi-sushi/staff/qr-settings',{method:'PATCH',cookie:managerCookie,body:{qrMode:'table'}});assert.equal(switchedBack.response.status,200);assert.equal((await request(`/api/public/koi-sushi/card/${tokens[1]}`)).response.status,409);const app=await readFile(new URL('../public/app.js',import.meta.url),'utf8'),index=await readFile(new URL('../public/index.html',import.meta.url),'utf8'),css=await readFile(new URL('../public/styles.css',import.meta.url),'utf8'),settings=await readFile(new URL('../public/features/settings/view.js',import.meta.url),'utf8'),tabs=await readFile(new URL('../public/features/tabs/view.js',import.meta.url),'utf8'),decoderResponse=await fetch(base+'/vendor/jsQR.js');assert.equal(decoderResponse.status,200);assert.match(await decoderResponse.text(),/webpackUniversalModuleDefinition/);assert.match(app,/function showCardPicker/);assert.match(app,/normalizeCardSearch/);assert.match(app,/data-select-cards/);assert.match(app,/BarcodeDetector/);assert.match(app,/getUserMedia/);assert.match(app,/capture="environment"/);assert.match(app,/createImageBitmap/);assert.match(app,/jsQR/);assert.match(app,/Fotografar QR do cart/);assert.match(app,/stopScanner/);assert.match(settings,/function settingsView/);assert.match(app,/\['settings','Configura/);assert.match(tabs,/data-settings-target/);assert.match(tabs,/const openTabForm=!cardMode&&permissions\.openTabs/);assert.match(app,/data-qr-add/);assert.match(app,/data-product-edit/);assert.match(app,/data-card-archive/);assert.match(settings,/settings-brand/);assert.match(index,/\/vendor\/jsQR\.js/);assert.match(css,/\.card-picker-results/);assert.match(css,/\.card-scan-preview video/);
});

test('MESA-024 separa regras QR por mesa do padrao e edita produtos existentes',async()=>{
  let state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data,table=state.tables[0];
  if(table.qrOverride){const reset=await request('/api/restaurants/koi-sushi/staff/qr-settings',{method:'PATCH',cookie:managerCookie,body:{resetTableId:table.id}});assert.equal(reset.response.status,200);state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;table=state.tables[0];}
  const keys=['show_menu','show_prices','show_items','show_total','allow_orders','allow_calls'],defaults=Object.fromEntries(keys.map(key=>[key,state.qrSettings[key]])),override={show_menu:false,show_prices:true,show_items:true,show_total:true,allow_orders:false,allow_calls:true};
  const added=await request('/api/restaurants/koi-sushi/staff/qr-settings',{method:'PATCH',cookie:managerCookie,body:{tableId:table.id,...override}});assert.equal(added.response.status,200);state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;assert.deepEqual(Object.fromEntries(keys.map(key=>[key,state.qrSettings[key]])),defaults);assert.deepEqual(Object.fromEntries(keys.map(key=>[key,state.tables.find(item=>item.id===table.id).qrOverride[key]])),Object.fromEntries(keys.map(key=>[key,override[key]?1:0])));
  const reset=await request('/api/restaurants/koi-sushi/staff/qr-settings',{method:'PATCH',cookie:managerCookie,body:{resetTableId:table.id}});assert.equal(reset.response.status,200);state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;assert.equal(state.tables.find(item=>item.id===table.id).qrOverride,null);assert.deepEqual(Object.fromEntries(keys.map(key=>[key,state.qrSettings[key]])),defaults);
  const created=await request('/api/restaurants/koi-sushi/staff/products',{method:'POST',cookie:managerCookie,body:{name:'Produto MESA-024',categoryId:state.categories[0].id,description:'Antes da edição',kind:'menu',priceCents:2500,options:[],festivalEligible:false,sellsExtra:true,available:true}});assert.equal(created.response.status,201);
  const edited=await request(`/api/restaurants/koi-sushi/staff/products/${created.data.id}`,{method:'PATCH',cookie:managerCookie,body:{name:'Produto MESA-024 editado',categoryId:state.categories[0].id,description:'Depois da edição',kind:'menu',priceCents:3100,options:[{name:'Tamanho',choices:['Pequeno','Grande']}],festivalEligible:true,sellsExtra:false,available:false}});assert.equal(edited.response.status,200);state=(await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie})).data;const product=state.products.find(item=>item.id===created.data.id);assert.equal(product.name,'Produto MESA-024 editado');assert.equal(product.description,'Depois da edição');assert.equal(product.price_cents,3100);assert.equal(product.available,0);assert.equal(product.festival_eligible,1);assert.equal(product.sells_extra,0);assert.deepEqual(product.options,[{name:'Tamanho',choices:['Pequeno','Grande']}]);
});

test('leitor QR local decodifica imagem capturada sem API nativa',async()=>{
  const source=await readFile(new URL('../public/vendor/jsQR.js',import.meta.url),'utf8'),context={self:{}};vm.runInNewContext(source,context);const expected='http://192.168.15.4:4174/r/koi-sushi/cartao/test-token',png=await QRCode.toBuffer(expected),decodedImage=await sharp(png).raw().ensureAlpha().toBuffer({resolveWithObject:true}),pixels=new Uint8ClampedArray(decodedImage.data.buffer,decodedImage.data.byteOffset,decodedImage.data.byteLength);assert.equal(context.self.jsQR(pixels,decodedImage.info.width,decodedImage.info.height)?.data,expected);
});
