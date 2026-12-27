import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer as createNetServer} from 'node:net';
import {DatabaseSync} from 'node:sqlite';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer as createViteServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi?ui=react',pretendToBeVisual:true});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new dom.window.Event('close'));};
const {render,screen,fireEvent,waitFor,cleanup,act}=await import('@testing-library/react');
const vite=await createViteServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:CustomerOrderingPage}=await vite.ssrLoadModule('/src/pages/customer/CustomerOrderingPage.jsx');
await vite.close();

async function withFreshDatabase(t,run){
  const directory=await mkdtemp(join(tmpdir(),'mesaflow-customer-'));
  const probe=createNetServer();probe.listen(0,'127.0.0.1');await new Promise(resolve=>probe.once('listening',resolve));
  const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
  const dbPath=join(directory,'fresh.sqlite');
  const child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../..',import.meta.url),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',MESAFLOW_DB:dbPath},stdio:'ignore'});
  const origin=`http://127.0.0.1:${port}`;
  t.after(async()=>{child.kill('SIGINT');await new Promise(resolve=>child.once('exit',resolve));await rm(directory,{recursive:true,force:true});});
  let ready=false;for(let attempt=0;attempt<160&&!ready;attempt++){try{ready=(await fetch(`${origin}/api/health`)).ok;}catch{}if(!ready)await new Promise(resolve=>setTimeout(resolve,50));}
  assert.equal(ready,true,'servidor deve iniciar com banco SQLite novo');
  await run({origin,dbPath});
}

test('jornada integrada do cliente: QR, estimativa, envio, SSE e recarga sem duplicação',async t=>withFreshDatabase(t,async({origin,dbPath})=>{
  const db=new DatabaseSync(dbPath);
  try{
    const restaurant=db.prepare("SELECT id FROM restaurants WHERE slug='koi-sushi'").get();
    const product=db.prepare("SELECT id FROM products WHERE restaurant_id=? AND name LIKE 'Temaki%' ORDER BY id LIMIT 1").get(restaurant.id);
    const tableId=Number(db.prepare('INSERT INTO dining_tables(restaurant_id,number,table_token,area) VALUES (?,?,?,?)').run(restaurant.id,99,'mesa-qa-integrada','QA').lastInsertRowid);
    const table=db.prepare('SELECT id,table_token FROM dining_tables WHERE id=?').get(tableId);
    const qrResponse=await fetch(`${origin}/api/public/koi-sushi/table/${table.table_token}`);
    assert.equal(qrResponse.status,200);const qr=await qrResponse.json();assert.equal(qr.state,'ready');
    const token=qr.customerToken;
    const request=async(path,options={})=>fetch(new URL(path,origin),options);
    const nativeFetch=globalThis.fetch;
    globalThis.fetch=(input,options)=>nativeFetch(new URL(String(input),origin),options);
    const streams=[];
    globalThis.EventSource=class{
      constructor(url){this.listeners={};this.closed=false;streams.push(this);this.controller=new AbortController();this.ready=new Promise(resolve=>{this.markReady=resolve;});
        nativeFetch(new URL(url,origin),{signal:this.controller.signal}).then(async response=>{const reader=response.body.getReader(),decoder=new TextDecoder();let buffer='';while(!this.closed){const {done,value}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});let split;while((split=buffer.indexOf('\n\n'))>=0){const event=buffer.slice(0,split);buffer=buffer.slice(split+2);const name=event.match(/^event: (.+)$/m)?.[1];if(name==='ready')this.markReady();if(name&&this.listeners[name])await act(async()=>{await this.listeners[name]({});});}}}).catch(()=>{});
      }
      addEventListener(name,listener){this.listeners[name]=listener;}
      close(){this.closed=true;this.controller.abort();}
    };

    const open=()=>render(React.createElement(CustomerOrderingPage,{route:{slug:'koi-sushi',token}}));
    let view=open();
    try{
      await screen.findByRole('heading',{name:'Temakis'});
      fireEvent.click(document.querySelector(`[data-product-card="${product.id}"] button`));
      fireEvent.change(screen.getByLabelText('Arroz'),{target:{value:'Sem arroz'}});
      fireEvent.click(screen.getByRole('button',{name:'Adicionar ao carrinho'}));
      await screen.findByText('1 item(ns) no carrinho');
      await waitFor(()=>assert.match(document.querySelector('.customer-cart-bar small')?.textContent||'',/R\$/));
      assert.match(document.querySelector('.customer-cart-bar small').textContent,/32,90/);
      fireEvent.click(screen.getByRole('button',{name:'Ver pedido'}));
      await waitFor(()=>assert.equal(Boolean(screen.queryByRole('dialog',{name:'Seu pedido'})),true));
      fireEvent.change(screen.getByLabelText(/^Observação para /),{target:{value:'Sem cebolinha'}});
      await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Enviar pedido à cozinha'}).disabled,false));fireEvent.click(screen.getByRole('button',{name:'Enviar pedido à cozinha'}));
      await waitFor(()=>assert.equal(Boolean(screen.queryByRole('dialog',{name:'Seu pedido'})),false));fireEvent.click(screen.getByRole('button',{name:'Minha comanda'}));await screen.findByText(/Pedido #\d+/);fireEvent.click(screen.getByRole('button',{name:'Fechar'}));
      const stored=db.prepare(`SELECT o.id,o.status,i.quantity,i.options_json,i.note FROM orders o JOIN order_items i ON i.order_id=o.id JOIN tabs t ON t.id=o.tab_id WHERE t.customer_token=?`).all(token);
      assert.equal(stored.length,1);assert.equal(stored[0].quantity,1);assert.deepEqual(JSON.parse(stored[0].options_json),[{group:'Arroz',value:'Sem arroz'}]);assert.equal(stored[0].note,'Sem cebolinha');
      const beforeReload=stored[0].id;
      const publicView=await (await request('/api/public/koi-sushi/tab/'+token)).json();
      const expected=db.prepare("SELECT SUM((i.quantity-i.promo_free_quantity-i.promo_discount_quantity)*i.unit_price_cents +i.promo_discount_quantity*COALESCE(i.promo_discount_price_cents,i.unit_price_cents)) AS total FROM order_items i JOIN orders o ON o.id=i.order_id JOIN tabs t ON t.id=o.tab_id WHERE t.customer_token=? AND o.status!='cancelled'").get(token).total;
      assert.equal(publicView.totalCents,expected);
      fireEvent.click(screen.getByRole('button',{name:'Minha comanda'}));
      assert.equal(Boolean(screen.getByText('Total da comanda')),true);
      fireEvent.click(screen.getByRole('button',{name:'Fechar'}));
      await streams[0].ready;
      const login=await request('/api/restaurants/koi-sushi/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'gerente',pin:'1234',password:'1234'})});
      assert.equal(login.status,200,'sessão da equipe usada para avançar o pedido');
      const staffCookie=login.headers.getSetCookie().map(value=>value.split(';',1)[0]).join('; ');
      await act(async()=>{const changed=await request(`/api/restaurants/koi-sushi/staff/orders/${beforeReload}`,{method:'PATCH',headers:{cookie:staffCookie,'content-type':'application/json'},body:JSON.stringify({status:'preparing'})});assert.equal(changed.status,200);});
      fireEvent.click(screen.getByRole('button',{name:'Minha comanda'}));await screen.findByText('Em preparo');fireEvent.click(screen.getByRole('button',{name:'Fechar'}));
      await act(async()=>{await request(`/api/public/koi-sushi/tab/${token}/calls`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({message:'Teste SSE integrado'})});});
      await screen.findByText('A equipe recebeu seu chamado.');
      view.unmount();cleanup();view=open();
      await screen.findByRole('button',{name:'Minha comanda'});fireEvent.click(screen.getByRole('button',{name:'Minha comanda'}));await screen.findByText(`Pedido #${beforeReload}`);
      assert.ok(screen.getByText('Em preparo'));
      const reloaded=db.prepare('SELECT o.id FROM orders o JOIN tabs t ON t.id=o.tab_id WHERE t.customer_token=?').all(token);
      assert.deepEqual(reloaded.map(row=>row.id),[beforeReload]);
      assert.equal((await request(`/api/public/koi-sushi/tab/${token}`)).status,200);
      assert.equal(db.prepare('SELECT COUNT(*) AS count FROM orders o JOIN tabs t ON t.id=o.tab_id WHERE t.customer_token=?').get(token).count,1);
    }finally{view.unmount();cleanup();globalThis.fetch=nativeFetch;for(const stream of streams)stream.close();}
  }finally{db.close();}
}));
