import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi/mesa/test-token?ui=react'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const streams=[];
globalThis.EventSource=class{listeners={};constructor(url){this.url=url;streams.push(this);}addEventListener(name,fn){this.listeners[name]=fn;}close(){this.closed=true;}emit(name){this.listeners[name]?.();}};
dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new dom.window.Event('close'));};
const {render,screen,fireEvent,waitFor,cleanup,act}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:CustomerOrderingPage}=await vite.ssrLoadModule('/src/pages/customer/CustomerOrderingPage.jsx');await vite.close();
const base={restaurant:{slug:'koi-sushi',name:'Koi Sushi',primaryColor:'#c9a66b'},tab:{id:10,code:'KOI-R01',tableNumber:1,area:'Salão',label:'Mesa 1',festivalGuests:0},qr:{allow_orders:1,allow_calls:1},categories:[{id:1,name:'Temakis'}],products:[{id:7,category_id:1,name:'Temaki salmão',description:'Salmão fresco',kind:'menu',price_cents:3290,festival_eligible:true,options:[{name:'Tamanho',choices:['Padrão','Grande']}],imageUrl:''}],promotions:[],orders:[],call:null};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});

test('MESA-045: opções, falha/recuperação, nota, envio, chamado e refresh SSE preservam carrinho',async()=>{
  streams.length=0;const calls=[];let estimateFails=true,orderFails=true,loads=0,activeCall=null;
  globalThis.fetch=async(path,options={})=>{const url=String(path),method=options.method||'GET',body=options.body?JSON.parse(options.body):null;calls.push({url,method,body});
    if(url.endsWith('/estimate')){if(estimateFails){estimateFails=false;return json({error:'Estimativa indisponível'},503);}return json({totalCents:3290,items:[{productId:7,quantity:1,freeQuantity:0,lineTotalCents:3290} ]});}
    if(url.endsWith('/orders')){if(orderFails){orderFails=false;return json({error:'Envio indisponível'},503);}return json({...base,orders:[{id:41,status:'new',items:[{id:81,name:'Temaki salmão',quantity:1,unitPriceCents:3290}]}]},201);}
    if(url.endsWith('/calls')){activeCall={id:5,status:'open'};return json(activeCall,201);}
    loads++;return json({...base,call:activeCall,tab:{...base.tab,label:`Mesa ${loads}`}});
  };
  const view=render(React.createElement(CustomerOrderingPage,{route:{slug:'koi-sushi',token:'test-token'}}));
  try{
    await screen.findByRole('heading',{name:'Temakis'});
    fireEvent.click(screen.getAllByRole('button',{name:'Adicionar Temaki salmão'})[0]);
    fireEvent.change(screen.getByLabelText('Tamanho'),{target:{value:'Grande'}});
    fireEvent.click(screen.getByRole('button',{name:'Adicionar ao carrinho'}));await screen.findByText('1 item(ns) no carrinho');
    await waitFor(()=>assert.ok(calls.some(call=>call.url.endsWith('/estimate'))));
    fireEvent.click(screen.getByRole('button',{name:'Ver pedido'}));await waitFor(()=>assert.equal(Boolean(screen.queryByRole('dialog',{name:'Seu pedido'})),true));
    await screen.findByRole('alert');
    assert.equal(document.querySelector('.customer-cart-bar small')?.textContent,'Não foi possível calcular');
    fireEvent.click(screen.getByRole('button',{name:'Tentar novamente'}));
    await waitFor(()=>assert.ok(!screen.queryByRole('button',{name:'Tentar novamente'})));
    fireEvent.change(screen.getByLabelText('Observação para Temaki salmão'),{target:{value:'Sem cebolinha'}});
    await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Enviar pedido à cozinha'}).disabled,false));fireEvent.click(screen.getByRole('button',{name:'Enviar pedido à cozinha'}));await screen.findByRole('alert');
    assert.equal(Boolean(screen.queryByRole('dialog',{name:'Seu pedido'})),true);
    await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Enviar pedido à cozinha'}).disabled,false));fireEvent.click(screen.getByRole('button',{name:'Enviar pedido à cozinha'}));await waitFor(()=>assert.equal(Boolean(screen.queryByRole('dialog',{name:'Seu pedido'})),false));fireEvent.click(screen.getByRole('button',{name:'Minha comanda'}));await screen.findByText('Pedido #41');fireEvent.click(screen.getByRole('button',{name:'Fechar'}));
    const orderCalls=calls.filter(call=>call.url.endsWith('/orders'));
    assert.equal(orderCalls.length,2);assert.deepEqual(orderCalls[1].body.items[0],{productId:7,quantity:1,options:[{group:'Tamanho',value:'Grande'}],note:'Sem cebolinha'});
    fireEvent.click(screen.getByRole('button',{name:/Atendimento/}));fireEvent.click(screen.getByRole('button',{name:'Chamar garçom'}));await screen.findByText('A equipe recebeu seu chamado.');
    fireEvent.click(screen.getAllByRole('button',{name:'Adicionar Temaki salmão'})[0]);fireEvent.click(screen.getByRole('button',{name:'Adicionar ao carrinho'}));await screen.findByText('1 item(ns) no carrinho');
    const before=loads;await act(async()=>streams[0].emit('orders_changed'));
    await waitFor(()=>assert.ok(loads>before));assert.ok(screen.getByText('1 item(ns) no carrinho'));
  }finally{view.unmount();cleanup();}
});
