import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';

test('festival posterior recalcula itens antigos imediatamente e sem duplicar cortesia',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'mesaflow-promo-test-'));
  const probe=createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));
  const port=probe.address().port;await new Promise(r=>probe.close(r));
  const path=join(dir,'test.sqlite');
  const child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../..',import.meta.url),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',MESAFLOW_DB:path},stdio:'ignore'});
  const exited=new Promise(r=>child.once('exit',r));
  t.after(async()=>{child.kill('SIGINT');await exited;await rm(dir,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+port;
  let ready=false;
  for(let i=0;i<150&&!ready;i++){try{ready=(await fetch(base+'/api/health')).ok;}catch{}if(!ready)await new Promise(r=>setTimeout(r,50));}
  assert.equal(ready,true);
  const db=new DatabaseSync(path);
  try{
    const restaurant=db.prepare("SELECT id,slug FROM restaurants WHERE slug='koi-sushi'").get();
    const table=db.prepare('SELECT id FROM dining_tables WHERE restaurant_id=? ORDER BY number LIMIT 1').get(restaurant.id);
    const temaki=db.prepare("SELECT id,price_cents FROM products WHERE restaurant_id=? AND name LIKE 'Temaki%' LIMIT 1").get(restaurant.id);
    const festival=db.prepare("SELECT id,price_cents FROM products WHERE restaurant_id=? AND kind='festival' ORDER BY id LIMIT 1").get(restaurant.id);
    const other=db.prepare("SELECT id,price_cents FROM products WHERE restaurant_id=? AND name='Hot roll'").get(restaurant.id);
    const token=randomBytes(24).toString('base64url');
    db.prepare('INSERT INTO tabs(restaurant_id,table_id,code,customer_token) VALUES (?,?,?,?)').run(restaurant.id,table.id,'QA-RETRO',token);
    const url=base+'/api/public/'+restaurant.slug+'/tab/'+token;
    const post=async items=>{const res=await fetch(url+'/orders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items})});assert.equal(res.status,201);return res.json();};
    const count=view=>view.orders.flatMap(o=>o.items).reduce((n,i)=>n+i.promoFreeQuantity+i.promoDiscountQuantity,0);
    let view=await post([{productId:temaki.id,quantity:7,options:[]},{productId:other.id,quantity:2,options:[]}]);assert.equal(count(view),0);
    view=await post([{productId:festival.id,quantity:1,options:[]}]);assert.equal(count(view),2);
    view=await post([{productId:festival.id,quantity:1,options:[]}]);assert.equal(count(view),4);
    const marked=view.orders.flatMap(o=>o.items).find(i=>i.productId===temaki.id);
    assert.equal(marked.promoFreeQuantity,4);assert.ok(Boolean(marked.promotionName));assert.equal(marked.originalUnitPriceCents,temaki.price_cents);assert.equal(marked.priceReferenceSource,'recorded');
    assert.equal(view.totalCents,2*other.price_cents+3*temaki.price_cents+2*festival.price_cents);
    const historyCount=()=>db.prepare("SELECT COUNT(*) AS n FROM order_history WHERE action='promotion_applied' AND order_id IN (SELECT id FROM orders WHERE tab_id=(SELECT id FROM tabs WHERE customer_token=?))").get(token).n;
    const before=historyCount();
    const again=await (await fetch(url)).json();assert.equal(count(again),4);assert.equal(again.totalCents,view.totalCents);assert.equal(historyCount(),before);
    const promotion=db.prepare("SELECT id FROM promotions WHERE restaurant_id=? AND kind='festival_benefit'").get(restaurant.id);
    db.prepare('UPDATE promotion_products SET discount_price_cents=? WHERE promotion_id=? AND product_id=?').run(1000,promotion.id,temaki.id);
    const discounted=await (await fetch(url)).json();assert.equal(count(discounted),4);
    assert.equal(discounted.totalCents,2*other.price_cents+3*temaki.price_cents+4*1000+2*festival.price_cents);
  }finally{db.close();}
});
