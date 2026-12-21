import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import { spawn,spawnSync } from 'node:child_process';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

let processServer,base,temp,managerCookie,kitchenCookie;
async function request(path,{method='GET',body,cookie}={}) {
  const response=await fetch(base+path,{method,headers:{...(body?{'content-type':'application/json'}:{}),...(cookie?{cookie}: {})},body:body?JSON.stringify(body):undefined});
  const data=response.status===204?null:await response.json();return {response,data};
}
async function login(username){const {response,data}=await request('/api/restaurants/koi-sushi/login',{method:'POST',body:{username,pin:'1234'}});assert.equal(response.status,200);return response.headers.get('set-cookie').split(';')[0];}

before(async()=>{
  temp=await mkdtemp(join(tmpdir(),'mesaflow-test-'));const server=new (await import('node:net')).Server();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;await new Promise(resolve=>server.close(resolve));
  base=`http://127.0.0.1:${port}`;processServer=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:String(port),MESAFLOW_DB:join(temp,'test.sqlite')},stdio:'ignore'});
  for(let i=0;i<100;i++){try{const r=await fetch(base+'/api/health');if(r.ok)break;}catch{}await new Promise(resolve=>setTimeout(resolve,50));}
  const health=await fetch(base+'/api/health');assert.equal(health.status,200);managerCookie=await login('gerente');kitchenCookie=await login('cozinha');
});
after(async()=>{if(processServer&&!processServer.killed){processServer.kill();await Promise.race([once(processServer,'exit'),new Promise(resolve=>setTimeout(resolve,1000))]);}if(temp)await rm(temp,{recursive:true,force:true});});

test('cliente abre cardápio sem conta e gerente vê a operação autenticada',async()=>{
  const guest=await request('/api/public/koi-sushi/tab/KOI-101');assert.equal(guest.response.status,200);assert.equal(guest.data.restaurant.name,'Koi Sushi');assert.ok(guest.data.products.some(p=>p.kind==='festival'));
  assert.equal(guest.data.tab.festivalGuests,0);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});assert.equal(state.response.status,200);assert.equal(state.data.currentUser.role,'manager');
  const denied=await request('/api/restaurants/koi-sushi/staff/state');assert.equal(denied.response.status,401);
});

test('demonstracao mantem duas promocoes ativas e aplica temaki cortesia ao festival',async()=>{
  const menu=await request('/api/public/koi-sushi/tab/KOI-101'),benefit=menu.data.promotions.find(p=>p.kind==='festival_benefit');
  assert.ok(menu.data.promotions.length>=2);assert.ok(menu.data.promotions.every(p=>p.active));
  assert.equal(benefit.name,'Festival: 2 temakis de salmão por pessoa');assert.deepEqual(benefit.days,[]);assert.equal(benefit.benefit_per_guest,2);
  const temaki=menu.data.products.find(p=>p.name==='Temaki salmão'),festival=menu.data.products.find(p=>p.name==='Festival adulto');
  const noFestival=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:7,label:'Teste sem festival'}});
  const regular=await request(`/api/public/koi-sushi/tab/${noFestival.data.code}/estimate`,{method:'POST',body:{items:[{productId:temaki.id,quantity:1}]}});
  assert.equal(regular.data.items[0].freeQuantity,0);assert.equal(regular.data.totalCents,3290);
  const withFestival=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:8,label:'Teste com festival'}});
  const estimate=await request(`/api/public/koi-sushi/tab/${withFestival.data.code}/estimate`,{method:'POST',body:{items:[{productId:festival.id,quantity:1},{productId:temaki.id,quantity:3}]}});
  const temakiLine=estimate.data.items.find(item=>item.productId===temaki.id);
  assert.equal(estimate.data.festivalGuests,1);assert.equal(temakiLine.freeQuantity,2);assert.equal(temakiLine.lineTotalCents,3290);assert.equal(estimate.data.totalCents,12280);
});

test('start page separates clean and operational demo flows',async()=>{
  const page=await fetch(base+'/'),html=await page.text();assert.equal(page.status,200);assert.match(html,/app\.js/);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});
  for(const code of ['KOI-D01','KOI-D02','KOI-D03'])assert.ok(state.data.tabs.some(tab=>tab.code===code));
  assert.ok(state.data.orders.some(order=>order.status==='new'));assert.ok(state.data.orders.some(order=>order.status==='preparing'));assert.ok(state.data.orders.some(order=>order.status==='ready'));
  assert.ok(state.data.calls.some(call=>call.tab_code==='KOI-D02'&&call.status==='open'));
  const clean=await request('/api/public/koi-sushi/tab/KOI-101');assert.equal(clean.data.orders.length,0);
});

test('customer, team and management routes load directly; old QR links redirect',async()=>{
  for(const path of ['/r/koi-sushi/mesa/KOI-101','/r/koi-sushi/equipe','/r/koi-sushi/gestao']){
    const response=await fetch(base+path);assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/text\/html/);assert.match(await response.text(),/id="app"/);
  }
  const old=await fetch(`${base}/?restaurant=koi-sushi&tab=KOI-101`,{redirect:'manual'});assert.equal(old.status,302);assert.equal(old.headers.get('location'),'/r/koi-sushi/mesa/KOI-101');
});

test('staff state and actions follow role permissions',async()=>{
  const serverCookie=await login('garcom'),manager=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),server=await request('/api/restaurants/koi-sushi/staff/state',{cookie:serverCookie}),kitchen=await request('/api/restaurants/koi-sushi/staff/state',{cookie:kitchenCookie});
  assert.ok(manager.data.staff.length);assert.equal(server.data.staff,undefined);assert.ok(Array.isArray(server.data.calls));assert.ok(server.data.tables.length);assert.equal(kitchen.data.calls,undefined);assert.equal(kitchen.data.tables,undefined);assert.ok(kitchen.data.orders.length);
  const demoCall=kitchen.data.orders.length&&((await request('/api/public/koi-sushi/tab/KOI-D02/calls',{method:'POST',body:{message:'teste'}})).data.id);
  const deniedCall=await request(`/api/restaurants/koi-sushi/staff/calls/${demoCall}/claim`,{method:'PATCH',cookie:kitchenCookie});assert.equal(deniedCall.response.status,403);
  const deniedQr=await fetch(`${base}/api/restaurants/koi-sushi/staff/tabs/KOI-101/qr.svg`,{headers:{cookie:kitchenCookie}});assert.equal(deniedQr.status,403);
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
  assert.equal((await request('/api/public/koi-sushi/tab/KOI-101')).data.orders.length,0);
});

test('gerente recebe imagem SVG de QR autenticada para a comanda',async()=>{
  const response=await fetch(`${base}/api/restaurants/koi-sushi/staff/tabs/KOI-101/qr.svg`,{headers:{cookie:managerCookie}});
  assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/image\/svg\+xml/);assert.match(await response.text(),/<svg/);
  const denied=await fetch(`${base}/api/restaurants/koi-sushi/staff/tabs/KOI-101/qr.svg`);assert.equal(denied.status,401);
});

test('gerente atualiza foto de produto e cliente recebe WebP no escopo do restaurante',async()=>{
  const menu=await request('/api/public/koi-sushi/tab/KOI-101'),product=menu.data.products.find(p=>p.name==='Hot roll');
  assert.match(product.imageUrl,/^\/images\/products\/hot-roll\.jpg$/);
  const form=new FormData();form.append('image',new Blob([await readFile(new URL('../public/images/products/uramaki-salmon.jpg',import.meta.url))],{type:'image/jpeg'}),'foto.jpg');
  const upload=await fetch(`${base}/api/restaurants/koi-sushi/staff/products/${product.id}/image`,{method:'POST',headers:{cookie:managerCookie},body:form});
  assert.equal(upload.status,200);const uploaded=await upload.json();assert.match(uploaded.imageUrl,/^\/api\/public\/koi-sushi\/products\/\d+\/image$/);
  const photo=await fetch(`${base}${uploaded.imageUrl}`);assert.equal(photo.status,200);assert.match(photo.headers.get('content-type'),/image\/webp/);assert.ok((await photo.arrayBuffer()).byteLength>1000);
  const refreshed=await request('/api/public/koi-sushi/tab/KOI-101');assert.equal(refreshed.data.products.find(p=>p.id===product.id).imageUrl,uploaded.imageUrl);
  const garcom=await login('garcom'),denied=await fetch(`${base}/api/restaurants/koi-sushi/staff/products/${product.id}/image`,{method:'POST',headers:{cookie:garcom},body:form});assert.equal(denied.status,403);
});

test('pedido do cliente, festival e benefício promocional chegam à cozinha',async()=>{
  const {data:created}=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:1,label:'Teste festival'}});assert.ok(created.code);
  const guestPath=`/api/public/koi-sushi/tab/${created.code}`;const {data:menu}=await request(guestPath);const festival=menu.products.find(p=>p.kind==='festival');const temaki=menu.products.find(p=>p.name==='Temaki salmão');
  const today=new Date().getDay();const promo=await request('/api/restaurants/koi-sushi/staff/promotions',{method:'POST',cookie:managerCookie,body:{name:'Benefício de teste',kind:'festival_benefit',days:[today],startTime:'00:00',endTime:'23:59',benefitPerGuest:2,productIds:[temaki.id]}});assert.equal(promo.response.status,201);
  const edited=await request(`/api/restaurants/koi-sushi/staff/promotions/${promo.data.id}`,{method:'PATCH',cookie:managerCookie,body:{name:'Beneficio revisado',kind:'festival_benefit',days:[today],startTime:'00:00',endTime:'23:59',benefitPerGuest:2,productIds:[temaki.id]}});assert.equal(edited.response.status,200);
  const estimate=await request(`${guestPath}/estimate`,{method:'POST',body:{items:[{productId:festival.id,quantity:2},{productId:temaki.id,quantity:5,options:[{group:'Arroz',value:'Sem arroz'}]}]}});assert.equal(estimate.response.status,200);assert.equal(estimate.data.festivalGuests,2);assert.equal(estimate.data.items.find(i=>i.productId===temaki.id).freeQuantity,4);assert.equal(estimate.data.items.find(i=>i.productId===temaki.id).lineTotalCents,3290);assert.equal((await request(guestPath)).data.orders.length,0);
  const placed=await request(`${guestPath}/orders`,{method:'POST',body:{items:[{productId:festival.id,quantity:2},{productId:temaki.id,quantity:5,options:[{group:'Arroz',value:'Sem arroz'}],note:'Pouco arroz'}]}});assert.equal(placed.response.status,201);
  const order=placed.data.orders[0];assert.equal(order.status,'new');const item=order.items.find(i=>i.name==='Temaki salmão');assert.equal(item.promoFreeQuantity,4);assert.equal(item.quantity,5);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:kitchenCookie});assert.ok(state.data.orders.some(o=>o.id===placed.data.orderId));
  const updated=await request(`/api/restaurants/koi-sushi/staff/orders/${placed.data.orderId}`,{method:'PATCH',cookie:kitchenCookie,body:{status:'preparing'}});assert.equal(updated.response.status,200);
  const refreshed=await request(guestPath);assert.equal(refreshed.data.orders.find(o=>o.id===placed.data.orderId).status,'preparing');
});

test('garçom lança pedido na comanda e gerente administra equipe e marca',async()=>{
  const {data:tab}=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:2,label:'Comanda do garçom'}});
  const garcom=await login('garcom'),menu=await request(`/api/public/koi-sushi/tab/${tab.code}`),hot=menu.data.products.find(p=>p.name==='Hot roll');
  const placed=await request('/api/restaurants/koi-sushi/staff/orders',{method:'POST',cookie:garcom,body:{tabId:tab.id,items:[{productId:hot.id,quantity:1,note:'Cortar ao meio'}]}});
  assert.equal(placed.response.status,201);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:kitchenCookie});assert.equal(state.data.orders.find(o=>o.id===placed.data.orderId).source,'server');
  const user=await request('/api/restaurants/koi-sushi/staff/users',{method:'POST',cookie:managerCookie,body:{username:'novo-garcom',displayName:'Novo garçom',role:'server',pin:'2468'}});assert.equal(user.response.status,201);
  const brand=await request('/api/restaurants/koi-sushi/staff/brand',{method:'PATCH',cookie:managerCookie,body:{name:'Koi Sushi Centro',primaryColor:'#d4ae70',logoUrl:''}});assert.equal(brand.response.status,200);
  const newLogin=await request('/api/restaurants/koi-sushi/login',{method:'POST',body:{username:'novo-garcom',pin:'2468'}});assert.equal(newLogin.response.status,200);
});

test('promocao de preco mostra o novo valor ao cliente',async()=>{
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie}),product=state.data.products.find(p=>p.name==='Hot roll');
  const today=new Date().getDay();
  const result=await request('/api/restaurants/koi-sushi/staff/promotions',{method:'POST',cookie:managerCookie,body:{name:'Preco de hoje',kind:'discount',days:[today],startTime:'00:00',endTime:'23:59',discountPriceCents:1990,productIds:[product.id]}});assert.equal(result.response.status,201);
  const customer=await request('/api/public/koi-sushi/tab/KOI-101'),promo=customer.data.promotions.find(p=>p.id===result.data.id);assert.equal(promo.prices[product.id],1990);
});

test('painel autenticado recebe chamados e atualizacoes em tempo real por SSE',async()=>{
  const serverCookie=await login('garcom'),anonymous=await fetch(`${base}/api/restaurants/koi-sushi/staff/events`),denied=await fetch(`${base}/api/restaurants/koi-sushi/staff/events`,{headers:{cookie:kitchenCookie}});
  assert.equal(anonymous.status,401);
  assert.equal(denied.status,403);
  const stream=await fetch(`${base}/api/restaurants/koi-sushi/staff/events`,{headers:{cookie:serverCookie,accept:'text/event-stream'}});
  assert.equal(stream.status,200);assert.match(stream.headers.get('content-type'),/text\/event-stream/);
  const reader=stream.body.getReader(),decoder=new TextDecoder();let buffer='';
  const readUntil=async(expected)=>{let timer;try{return await Promise.race([ (async()=>{while(!buffer.includes(expected)){const item=await reader.read();if(item.done)throw new Error('Stream SSE encerrado inesperadamente');buffer+=decoder.decode(item.value,{stream:true});}const result=buffer;buffer=buffer.slice(buffer.indexOf(expected)+expected.length);return result;})(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`Evento SSE ausente: ${expected}`)),1500);})]);}finally{clearTimeout(timer);}};
  try{
    await readUntil('event: ready');
    const tab=await request('/api/restaurants/koi-sushi/staff/tabs',{method:'POST',cookie:managerCookie,body:{tableId:4,label:'Chamada em tempo real'}});
    const opened=await request(`/api/public/koi-sushi/tab/${tab.data.code}/calls`,{method:'POST',body:{message:'Preciso de atendimento'}});assert.equal(opened.response.status,201);
    assert.match(await readUntil('event: calls_changed'),/data: \{\}/);
    const claimed=await request(`/api/restaurants/koi-sushi/staff/calls/${opened.data.id}/claim`,{method:'PATCH',cookie:serverCookie});assert.equal(claimed.response.status,200);
    assert.match(await readUntil('event: calls_changed'),/data: \{\}/);
  }finally{await reader.cancel();}
});

test('chamado aparece na fila e pode ser assumido pela equipe',async()=>{
  const opened=await request('/api/public/koi-sushi/tab/KOI-101/calls',{method:'POST',body:{message:'Tirar uma dúvida'}});assert.equal(opened.response.status,201);
  const state=await request('/api/restaurants/koi-sushi/staff/state',{cookie:managerCookie});assert.ok(state.data.calls.some(c=>c.id===opened.data.id));
  const claimed=await request(`/api/restaurants/koi-sushi/staff/calls/${opened.data.id}/claim`,{method:'PATCH',cookie:managerCookie});assert.equal(claimed.response.status,200);
});
