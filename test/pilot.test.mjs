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

test('React is served by default for restaurant and staff routes',async()=>{
  const staff=await fetch(base+'/r/koi-sushi/equipe'),staffHtml=await staff.text();
  assert.equal(staff.status,200);assert.match(staffHtml,/\/react\/assets\/index-[\w-]+\.js/);
  const preview=await fetch(base+'/r/koi-sushi/equipe?ui=react'),previewHtml=await preview.text();
  assert.equal(preview.status,200);assert.match(previewHtml,/\/react\/assets\/index-[\w-]+\.js/);
  const scriptPath=previewHtml.match(/src="([^"]+\.js)"/)?.[1];assert.ok(scriptPath);
  const script=await fetch(base+scriptPath);assert.equal(script.status,200);assert.match(script.headers.get('content-type')||'',/javascript/);
  const landing=await fetch(base+'/r/koi-sushi?ui=react'),landingHtml=await landing.text();
  assert.equal(landing.status,200);assert.match(landingHtml,/\/react\/assets\/index-[\w-]+\.js/);
  const defaultLanding=await fetch(base+'/r/koi-sushi'),defaultLandingHtml=await defaultLanding.text();
  assert.equal(defaultLanding.status,200);assert.match(defaultLandingHtml,/\/react\/assets\/index-[\w-]+\.js/);
  const root=await fetch(base+'/'),rootHtml=await root.text();
  assert.equal(root.status,200);assert.match(rootHtml,/\/react\/assets\/index-[\w-]+\.js/);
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

test('landing pública mantém o cardápio público e usa a entrada React',async()=>{
  const page=await fetch(base+'/'),html=await page.text();assert.equal(page.status,200);assert.match(html,/react\/assets\/index-[\w-]+\.js/);
  const landing=await request('/api/public/koi-sushi/landing');assert.equal(landing.response.status,200);assert.equal(landing.data.qrMode,'table');assert.equal(landing.data.restaurant.slug,'koi-sushi');assert.ok(landing.data.categories.length);assert.ok(landing.data.products.length);assert.ok(Array.isArray(landing.data.promotions));
  for(const key of ['tabs','orders','calls','totalCents','customerToken'])assert.equal(Object.hasOwn(landing.data,key),false,`landing não deve expor ${key}`);
  assert.equal((await request('/api/public/restaurante-inexistente/landing')).response.status,404);
});

test('customer, team and management routes load directly; old QR links redirect',async()=>{
  const staffState=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),cleanTab=staffState.data.tabs.find(tab=>tab.code==='KOI-101');
  for(const path of [`/r/koi-sushi/mesa/${cleanTab.customer_token}`,`/r/koi-sushi/mesa-fixa/${staffState.data.tables[0].table_token}`,'/r/koi-sushi/equipe','/r/koi-sushi/gestao']){
    const response=await fetch(base+path);assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/html/);assert.match(await response.text(),/react\/assets\/index-[\w-]+\.js/);
  }
  const old=await fetch(`${base}/?restaurant=koi-sushi&tab=KOI-101`,{redirect:'manual'});assert.equal(old.status,302);assert.equal(old.headers.get('location'),'/r/koi-sushi/mesa/KOI-101');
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

test('chamado aparece na fila e pode ser assumido pela equipe',async()=>{
  const opened=await request(await publicTabPath('KOI-101','/calls'),{method:'POST',body:{message:'Tirar uma dúvida'}});assert.equal(opened.response.status,201);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});assert.ok(state.data.calls.some(c=>c.id===opened.data.id));
  const claimed=await request(`/api/restaurants/koi-sushi/staff/calls/${opened.data.id}/claim`,{method:'PATCH',cookie:managerCookie});assert.equal(claimed.response.status,200);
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


test('login permite novo navegador ao gerente e exige convite para os demais',async()=>{
  const loginPath='/api/restaurants/koi-sushi/login';
  const denied=await request(loginPath,{method:'POST',body:{username:'garcom',password:'Teste-seguro-garcom',deviceLabel:'Dispositivo'}});
  assert.equal(denied.response.status,403);
  const managerNew=await request(loginPath,{method:'POST',body:{username:'gerente',pin:'1234'}});
  assert.equal(managerNew.response.status,200);
  const accepted=await request(loginPath,{method:'POST',cookie:managerCookie,body:{username:'gerente',pin:'1234',deviceLabel:'Rótulo falsificado'}});
  assert.equal(accepted.response.status,200);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});
  assert.ok(state.data.devices.every(device=>device.label!=='Rótulo falsificado'));
});

test('configuração de tempo por restaurante exige gestão',async()=>{
  const path='/api/restaurants/koi-sushi/staff';
  const initial=await request(path+'/state',{cookie:managerCookie});
  const original=initial.data.orderTiming;
  const changed={...original,showElapsed:false,stages:{...original.stages,new:{warningMinutes:4,lateMinutes:8}}};
  try{
    const denied=await request(path+'/order-timing',{method:'PATCH',cookie:kitchenCookie,body:changed});
    assert.equal(denied.response.status,403);
    const invalid=await request(path+'/order-timing',{method:'PATCH',cookie:managerCookie,body:{...changed,stages:{...changed.stages,new:{warningMinutes:8,lateMinutes:4}}}});
    assert.equal(invalid.response.status,400);
    const saved=await request(path+'/order-timing',{method:'PATCH',cookie:managerCookie,body:changed});
    assert.equal(saved.response.status,200);
    const kitchen=await request(path+'/state',{cookie:kitchenCookie});
    assert.deepEqual(kitchen.data.orderTiming,changed);
  }finally{
    const restored=await request(path+'/order-timing',{method:'PATCH',cookie:managerCookie,body:original});
    assert.equal(restored.response.status,200);
  }
});

test('preparo por produto preserva cobrança e atualiza pedidos em andamento',async()=>{
  const root='/api/restaurants/koi-sushi/staff';
  const state=async()=> (await request(root+'/state',{cookie:managerCookie})).data;
  const initial=await state(),festival=initial.products.find(p=>p.name==='Festival adulto');
  assert.equal(festival.requires_prep,0);
  assert.equal(initial.products.find(p=>p.name==='Temaki salmão').requires_prep,1);
  const payload={name:'Item de teste de preparo',kind:'menu',priceCents:1900,options:[],requiresPrep:false};
  const created=await request(root+'/products',{method:'POST',cookie:managerCookie,body:payload});
  assert.equal(created.response.status,201);
  const productId=created.data.id;
  const tab=await request(root+'/tabs',{method:'POST',cookie:managerCookie,body:{tableId:1,label:'Teste preparo'}});
  const tabId=tab.data.id;
  const place=async items=>{const result=await request(root+'/orders',{method:'POST',cookie:managerCookie,body:{tabId,items}});assert.equal(result.response.status,201);return result.data.orderId;};
  const only=await place([{productId:festival.id,quantity:1}]);
  const mixed=await place([{productId,quantity:1},{productId:festival.id,quantity:1}]);
  const get=async id=>(await state()).orders.find(o=>o.id===id);
  assert.equal((await get(only)).auto_no_prep,1);
  assert.equal((await get(mixed)).status,'served');
  const patch=async requiresPrep=>request(root+'/products/'+productId,{method:'PATCH',cookie:managerCookie,body:{...payload,requiresPrep}});
  assert.equal((await patch(true)).response.status,200);
  let order=await get(mixed);
  assert.equal(order.status,'new');assert.equal(order.auto_no_prep,0);
  assert.equal(order.items.find(i=>i.productId===productId).requiresPrep,1);
  assert.equal(order.items.find(i=>i.productId===festival.id).requiresPrep,0);
  assert.equal((await request(root+'/orders/'+mixed,{method:'PATCH',cookie:managerCookie,body:{status:'ready'}})).response.status,200);
  assert.equal((await patch(false)).response.status,200);
  assert.equal((await get(mixed)).auto_no_prep,1);
  assert.equal((await patch(true)).response.status,200);
  assert.equal((await get(mixed)).status,'new');
  assert.equal((await request(root+'/products/'+productId,{method:'PATCH',cookie:kitchenCookie,body:{...payload,requiresPrep:false}})).response.status,403);
  assert.equal((await patch('invalid')).response.status,400);
  const guest=await request(await publicTabPath(tab.data.code));
  assert.equal(guest.data.tab.festivalGuests,2);
  assert.ok(guest.data.orders.find(o=>o.id===only).items[0].unitPriceCents>0);
  assert.equal((await request(root+'/orders/'+mixed,{method:'PATCH',cookie:managerCookie,body:{status:'served'}})).response.status,200);
  assert.equal((await patch(false)).response.status,200);
  order=await get(mixed);assert.equal(order.auto_no_prep,0);
  assert.equal(order.items.find(i=>i.productId===productId).requiresPrep,1);
  const second=await request(root+'/products',{method:'POST',cookie:managerCookie,body:{name:'Outro preparo',kind:'menu',priceCents:100,options:[],requiresPrep:true}});
  assert.equal(second.response.status,201);
  const ready=await place([{productId,quantity:1},{productId:second.data.id,quantity:1}]);
  assert.equal((await request(root+'/orders/'+ready,{method:'PATCH',cookie:managerCookie,body:{status:'ready'}})).response.status,200);
  assert.equal((await patch(true)).response.status,200);
  assert.equal((await get(ready)).status,'new');
  assert.equal((await request(root+'/orders/'+ready,{method:'PATCH',cookie:managerCookie,body:{status:'served'}})).response.status,200);
  const closed=await request(root+'/tab',{method:'PATCH',cookie:managerCookie,body:{id:tabId,status:'closed'}});
  assert.equal(closed.response.status,200);assert.equal(closed.data.warning,'');
});
