import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi/mesa/test-token?ui=react'});
globalThis.window=dom.window;
globalThis.document=dom.window.document;
globalThis.HTMLElement=dom.window.HTMLElement;
globalThis.Node=dom.window.Node;
globalThis.FormData=dom.window.FormData;
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
globalThis.EventSource=class {
  addEventListener(){}
  close(){}
};
dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');this.dispatchEvent(new dom.window.Event('close'));};

const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:CustomerOrderingPage}=await vite.ssrLoadModule('/src/pages/customer/CustomerOrderingPage.jsx');
await vite.close();

test('cliente adiciona item, consulta estimativa e envia pedido na experiência React',async()=>{
  const customer={
    restaurant:{slug:'koi-sushi',name:'Koi Sushi',primaryColor:'#c9a66b'},
    tab:{id:10,code:'KOI-R01',tableNumber:1,area:'Salão',label:'Mesa 1',festivalGuests:0},
    qr:{allow_orders:1,allow_calls:1},
    categories:[{id:1,name:'Temakis'}],
    products:[{id:7,category_id:1,name:'Temaki salmão',description:'Salmão fresco',kind:'menu',price_cents:3290,festival_eligible:true,options:[],imageUrl:''}],
    promotions:[],orders:[],call:null
  };
  const calls=[];
  globalThis.fetch=async(path,options={})=>{
    const url=String(path),method=options.method||'GET';calls.push({url,method,body:options.body?JSON.parse(options.body):null});
    if(url.endsWith('/estimate'))return new Response(JSON.stringify({totalCents:3290,items:[{productId:7,quantity:1,freeQuantity:0,lineTotalCents:3290}]}),{status:200,headers:{'content-type':'application/json'}});
    if(url.endsWith('/orders'))return new Response(JSON.stringify({...customer,orders:[{id:41,status:'new',items:[{id:81,name:'Temaki salmão',quantity:1,unitPriceCents:3290,promoFreeQuantity:0,promoDiscountQuantity:0}]}]}),{status:201,headers:{'content-type':'application/json'}});
    if(url.endsWith('/calls'))return new Response(JSON.stringify({id:5,status:'open'}),{status:201,headers:{'content-type':'application/json'}});
    return new Response(JSON.stringify(customer),{status:200,headers:{'content-type':'application/json'}});
  };

  const view=render(React.createElement(CustomerOrderingPage,{route:{slug:'koi-sushi',token:'test-token'}}));
  try{
    await screen.findByRole('heading',{name:'Temakis'});
    fireEvent.click(screen.getAllByRole('button',{name:'Adicionar Temaki salmão'})[0]);
    fireEvent.click(screen.getByRole('button',{name:'Adicionar ao carrinho'}));
    await screen.findByText('1 item(ns) no carrinho');
    await waitFor(()=>assert.ok(calls.some(call=>call.url.endsWith('/estimate'))));
    fireEvent.click(screen.getByRole('button',{name:'Ver pedido'}));
    await waitFor(()=>assert.equal(Boolean(screen.queryByRole('dialog',{name:'Seu pedido'})),true));
    fireEvent.click(screen.getByRole('button',{name:'Enviar pedido à cozinha'}));
    fireEvent.click(screen.getByRole('button',{name:'Minha comanda'}));
    await screen.findByText('Pedido #41');
    const orderCall=calls.find(call=>call.url.endsWith('/orders'));
    assert.equal(orderCall.method,'POST');
    assert.deepEqual(orderCall.body.items.map(item=>({productId:item.productId,quantity:item.quantity})),[{productId:7,quantity:1}]);
  }finally{view.unmount();cleanup();}
});
