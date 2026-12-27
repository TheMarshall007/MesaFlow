import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';

// Isolates all demo writes from the application's normal database.
const directory=mkdtempSync(join(tmpdir(),'mesaflow-scroll-'));
process.env.MESAFLOW_DB=join(directory,'demo.sqlite');
process.env.HOST='127.0.0.1';
process.env.PORT=process.env.PORT||'4199';
let db;
process.on('exit',()=>{try{db?.close();}catch{}try{rmSync(directory,{recursive:true,force:true});}catch{}});
({db}=await import('../src/db.mjs'));
const restaurant=db.prepare("SELECT id,slug FROM restaurants WHERE slug='koi-sushi'").get();
const table=db.prepare('SELECT id FROM dining_tables WHERE restaurant_id=? AND number=1').get(restaurant.id);
const products=db.prepare("SELECT id,name,price_cents FROM products WHERE restaurant_id=? AND available=1 AND kind='menu' ORDER BY id").all(restaurant.id);
if(!table||!products.length)throw Error('Dados demonstrativos indisponíveis');
const token=randomBytes(32).toString('base64url');
db.exec('BEGIN');
try{
  const tabId=Number(db.prepare('INSERT INTO tabs(restaurant_id,table_id,code,customer_token,label) VALUES (?,?,?,?,?)')
    .run(restaurant.id,table.id,'QA-SCROLL',token,'Teste de rolagem').lastInsertRowid);
  const addOrder=db.prepare("INSERT INTO orders(restaurant_id,tab_id,source,status) VALUES (?,?,'guest',?)");
  const addItem=db.prepare('INSERT INTO order_items(restaurant_id,order_id,product_id,product_name,quantity,unit_price_cents) VALUES (?,?,?,?,?,?)');
  for(let n=0;n<4;n++){
    const orderId=Number(addOrder.run(restaurant.id,tabId,['new','preparing','ready','served'][n]).lastInsertRowid);
    for(let j=0;j<5;j++){
      const p=products[(n*5+j)%products.length];
      addItem.run(restaurant.id,orderId,p.id,p.name,1+(j%2),p.price_cents);
    }
  }
  db.exec('COMMIT');
}catch(error){db.exec('ROLLBACK');throw error;}
await import('../src/server.mjs');
console.log('Comanda de teste com 20 linhas: http://127.0.0.1:'+process.env.PORT+'/r/'+restaurant.slug+'/mesa/'+token);
