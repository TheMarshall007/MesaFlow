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

test('MESA-057: gerente revisa pendência, confirma fechamento e recupera histórico e total após recarga',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'mesaflow-management-'));
  const probe=createServer();probe.listen(0,'127.0.0.1');await new Promise(resolve=>probe.once('listening',resolve));
  const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
  const dbPath=join(directory,'isolated.sqlite');
  const child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../..',import.meta.url),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',MESAFLOW_DB:dbPath},stdio:'ignore'});
  const origin=`http://127.0.0.1:${port}`,api='/api/restaurants/koi-sushi';
  t.after(async()=>{child.kill('SIGINT');await new Promise(resolve=>child.once('exit',resolve));await rm(directory,{recursive:true,force:true});});
  let ready=false;for(let attempt=0;attempt<160&&!ready;attempt++){try{ready=(await fetch(`${origin}/api/health`)).ok;}catch{}if(!ready)await new Promise(resolve=>setTimeout(resolve,50));}
  assert.equal(ready,true,'servidor inicia com SQLite isolado');
  const request=(path,{session,method='GET',body}={})=>fetch(`${origin}${path}`,{method,headers:{...(session?{cookie:session}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const login=async username=>{const response=await request(`${api}/login`,{method:'POST',body:{username,pin:'1234',password:'1234'}});assert.equal(response.status,200,`login ${username}`);return cookie(response);};
  const manager=await login('gerente');
  const invite=await request(`${api}/staff/users/2/invite`,{session:manager,method:'POST'});assert.equal(invite.status,201);
  const token=new URL((await json(invite)).activationUrl).searchParams.get('invite');
  const accept=await request(`${api}/invite/accept`,{method:'POST',body:{token,password:'senha-mesa057-segura'}});assert.equal(accept.status,200);
  const server=cookie(accept);
  const db=new DatabaseSync(dbPath);
  try{
    const restaurant=db.prepare("SELECT id FROM restaurants WHERE slug='koi-sushi'").get();
    const table=db.prepare('SELECT id FROM dining_tables WHERE restaurant_id=? AND active=1 ORDER BY id LIMIT 1').get(restaurant.id);
    const product=db.prepare("SELECT id,price_cents FROM products WHERE restaurant_id=? AND kind='menu' AND available=1 ORDER BY id LIMIT 1").get(restaurant.id);
    assert.ok(table&&product,'fixtures da casa isolada');
    const created=await request(`${api}/staff/tabs`,{session:server,method:'POST',body:{tableId:table.id,label:'MESA-057 QA'}});assert.equal(created.status,201);
    const tab=await json(created);
    const submitted=await request(`${api}/staff/orders`,{session:server,method:'POST',body:{tabId:tab.id,items:[{productId:product.id,quantity:2,options:[],note:'teste fechamento'}]}});assert.equal(submitted.status,201);
    const orderId=(await json(submitted)).orderId;
    assert.equal((await request(`${api}/staff/tab-pending`,{session:server,method:'POST',body:{tabId:tab.id,orderId,action:'served'}})).status,403,'garçom não resolve pendência de fechamento');
    assert.equal((await request(`${api}/staff/tab`,{session:server,method:'PATCH',body:{id:tab.id,status:'closed'}})).status,403,'garçom não confirma fechamento');
    assert.equal(db.prepare("SELECT status FROM orders WHERE id=?").get(orderId).status,'new','negações não alteram pedido');
    const reviewed=await request(`${api}/staff/tab-pending`,{session:manager,method:'POST',body:{tabId:tab.id,orderId,action:'served',observation:'Conferido pelo gerente'}});
    assert.equal(reviewed.status,200,'gerente marca a pendência como entregue');
    const closed=await request(`${api}/staff/tab`,{session:manager,method:'PATCH',body:{id:tab.id,status:'closed'}});assert.equal(closed.status,200);
    const state=await json(await request(`${api}/staff/state`,{session:manager}));
    const persisted=state.tabs.find(item=>item.id===tab.id);
    assert.equal(persisted.status,'closed','estado encerrado recuperado após nova consulta');
    assert.equal(persisted.closed_at!==null,true,'horário do fechamento persistido');
    const reloadedOrder=db.prepare('SELECT status FROM orders WHERE id=?').get(orderId);
    assert.equal(reloadedOrder.status,'served','pedido revisado continua entregue após recarga');
    const history=db.prepare('SELECT action,details_json FROM order_history WHERE order_id=? ORDER BY id').all(orderId);
    assert.equal(history.at(-1).action,'marked_served_at_close','histórico registra a revisão gerencial');
    assert.match(history.at(-1).details_json,/Conferido pelo gerente/);
    const total=db.prepare("SELECT SUM((i.quantity-i.promo_free_quantity-i.promo_discount_quantity)*i.unit_price_cents+i.promo_discount_quantity*COALESCE(i.promo_discount_price_cents,i.unit_price_cents)) AS cents FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.tab_id=? AND o.status!='cancelled'").get(tab.id).cents;
    assert.equal(total,product.price_cents*2,'total persistido corresponde às quantidades cobradas');
  }finally{db.close();}
});
