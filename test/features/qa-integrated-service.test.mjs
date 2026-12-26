import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';

const cookie=response=>response.headers.getSetCookie().map(value=>value.split(';',1)[0]).join('; ');
const json=response=>response.json();

test('MESA-056: garçom e cozinha integram chamado, pedido, preparo, lote e entrega em banco isolado',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'mesaflow-service-'));
  const probe=createServer();probe.listen(0,'127.0.0.1');await new Promise(resolve=>probe.once('listening',resolve));
  const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
  const dbPath=join(directory,'fresh.sqlite');
  const child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../..',import.meta.url),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',MESAFLOW_DB:dbPath},stdio:'ignore'});
  const origin=`http://127.0.0.1:${port}`,api='/api/restaurants/koi-sushi';
  t.after(async()=>{child.kill('SIGINT');await new Promise(resolve=>child.once('exit',resolve));await rm(directory,{recursive:true,force:true});});
  let ready=false;for(let attempt=0;attempt<160&&!ready;attempt++){try{ready=(await fetch(`${origin}/api/health`)).ok;}catch{}if(!ready)await new Promise(resolve=>setTimeout(resolve,50));}
  assert.equal(ready,true,'servidor deve iniciar com SQLite temporário');
  const request=(path,{session,method='GET',body}={})=>fetch(`${origin}${path}`,{method,headers:{...(session?{cookie:session}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const login=async username=>{const response=await request(`${api}/login`,{method:'POST',body:{username,pin:'1234',password:'1234'}});assert.equal(response.status,200,`login ${username}`);return cookie(response);};
  const manager=await login('gerente');
  const bindDevice=async userId=>{
    const invite=await request(`${api}/staff/users/${userId}/invite`,{session:manager,method:'POST'});assert.equal(invite.status,201);
    const token=new URL((await json(invite)).activationUrl).searchParams.get('invite');
    const accept=await request(`${api}/invite/accept`,{method:'POST',body:{token,password:'senha-integrada-segura'}});assert.equal(accept.status,200);
    return cookie(accept);
  };
  const server=await bindDevice(2),kitchen=await bindDevice(3);
  const stream=await fetch(`${origin}${api}/staff/events`,{headers:{cookie:kitchen}});assert.equal(stream.status,200,'sessão da cozinha conecta na fila ao vivo');
  const reader=stream.body.getReader(),decoder=new TextDecoder();let eventBuffer='';
  const nextEvent=async name=>{for(let attempts=0;attempts<20;attempts++){let boundary=eventBuffer.indexOf('\n\n');while(boundary>=0){const frame=eventBuffer.slice(0,boundary);eventBuffer=eventBuffer.slice(boundary+2);const match=frame.match(/^event: (.+)$/m);if(match?.[1]===name)return;boundary=eventBuffer.indexOf('\n\n');}const read=reader.read();const timeout=new Promise((_,reject)=>setTimeout(()=>reject(new Error(`SSE sem evento ${name}`)),1500));const {done,value}=await Promise.race([read,timeout]);assert.equal(done,false,'SSE continua conectado');eventBuffer+=decoder.decode(value,{stream:true});}assert.fail(`evento SSE ${name} não recebido`);};
  const db=new DatabaseSync(dbPath);
  try{
    const restaurant=db.prepare("SELECT id FROM restaurants WHERE slug='koi-sushi'").get();
    const product=db.prepare("SELECT id,name,price_cents FROM products WHERE restaurant_id=? AND kind='menu' AND available=1 ORDER BY id LIMIT 1").get(restaurant.id);
    const tables=db.prepare('SELECT id,number FROM dining_tables WHERE restaurant_id=? AND active=1 ORDER BY id LIMIT 2').all(restaurant.id);
    assert.ok(product&&tables.length>=2,'fixtures de cardápio e mesas disponíveis');
    const makeTab=db.prepare('INSERT INTO tabs(restaurant_id,table_id,code,customer_token,customer_access_code,label,opened_by) VALUES (?,?,?,?,?,?,?)');
    const serverId=db.prepare("SELECT id FROM users WHERE restaurant_id=? AND username='garcom'").get(restaurant.id).id;
    const tabs=tables.map((table,index)=>{const id=Number(makeTab.run(restaurant.id,table.id,`QA056-${index}`,`qa056-token-${index}`,`QA56-${index}`,`QA mesa ${index}`,serverId).lastInsertRowid);return {id,token:`qa056-token-${index}`};});
    db.prepare('INSERT INTO kitchen_grouping_settings(restaurant_id,enabled) VALUES (?,1) ON CONFLICT(restaurant_id) DO UPDATE SET enabled=1').run(restaurant.id);
    db.prepare('INSERT INTO kitchen_grouping_products(restaurant_id,product_id,enabled) VALUES (?,?,1) ON CONFLICT(restaurant_id,product_id) DO UPDATE SET enabled=1').run(restaurant.id,product.id);
    const customerCall=await request(`/api/public/koi-sushi/tab/${tabs[0].token}/calls`,{method:'POST',body:{message:'QA integrado MESA-056'}});
    await nextEvent('ready');
    assert.equal(customerCall.status,201);const callId=(await json(customerCall)).id;
    assert.equal((await request(`${api}/staff/calls/${callId}/claim`,{session:server,method:'PATCH'})).status,200);
    assert.equal(db.prepare('SELECT status FROM service_calls WHERE id=?').get(callId).status,'claimed');
    const first=await request(`${api}/staff/orders`,{session:server,method:'POST',body:{tabId:tabs[0].id,items:[{productId:product.id,quantity:1,options:[],note:'QA lote'}]}});
    assert.equal(first.status,201);const firstId=(await json(first)).orderId;
    await nextEvent('orders_changed');
    const second=await request(`${api}/staff/orders`,{session:server,method:'POST',body:{tabId:tabs[1].id,items:[{productId:product.id,quantity:1,options:[],note:'QA lote'}]}});
    assert.equal(second.status,201);const secondId=(await json(second)).orderId;
    assert.equal((await request(`${api}/staff/orders/${firstId}`,{session:server,method:'PATCH',body:{status:'preparing'}})).status,403,'garçom não avança preparo');
    assert.equal((await request(`${api}/staff/orders/${firstId}`,{session:kitchen,method:'PATCH',body:{status:'served'}})).status,403,'cozinha não confirma entrega');
    const staffState=await json(await request(`${api}/staff/state`,{session:kitchen}));
    assert.equal(staffState.orders.filter(order=>[firstId,secondId].includes(order.id)).length,2,'a sessão da cozinha vê os dois pedidos');
    assert.equal(staffState.kitchenGrouping.enabled,true);
    assert.equal(staffState.kitchenGrouping.eligibleProductIds.includes(product.id),true);
    for(const orderId of [firstId,secondId]){
      assert.equal((await request(`${api}/staff/orders/${orderId}`,{session:kitchen,method:'PATCH',body:{status:'preparing'}})).status,200);
      assert.equal((await request(`${api}/staff/orders/${orderId}`,{session:kitchen,method:'PATCH',body:{status:'ready'}})).status,200);
    }
    assert.deepEqual(db.prepare('SELECT status FROM orders WHERE id IN (?,?) ORDER BY id').all(firstId,secondId).map(row=>row.status),['ready','ready']);
    const {buildKitchenBatches}=await import('../../public/features/kitchen/batching.js');
    const batchOrders=db.prepare(`SELECT o.id,o.status, i.id AS itemId,i.product_id AS productId,i.product_name AS name,i.quantity,i.options_json FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.id IN (?,?) ORDER BY o.id`).all(firstId,secondId).map(row=>({id:row.id,status:row.status,items:[{id:row.itemId,productId:row.productId,name:row.name,quantity:row.quantity,options:JSON.parse(row.options_json)}]}));
    const readyOrders=batchOrders.map(order=>({...order,status:'ready'}));
    assert.equal(buildKitchenBatches(readyOrders,[product.id]).batches.length,1,'itens elegíveis iguais de pedidos distintos podem ser agrupados');
    assert.equal((await request(`${api}/staff/orders/${firstId}`,{session:server,method:'PATCH',body:{status:'served'}})).status,200);
    assert.deepEqual(db.prepare('SELECT status FROM orders WHERE id IN (?,?) ORDER BY id').all(firstId,secondId).map(row=>row.status),['served','ready']);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM order_history WHERE order_id=? AND action='status_changed'").get(firstId).count,3,'iniciar, pronto e entrega ficam registrados');
  }finally{db.close();await reader.cancel();}
});
