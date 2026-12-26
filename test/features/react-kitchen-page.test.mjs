import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi/equipe?ui=react'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
globalThis.EventSource=class {addEventListener(){} close(){}};

const {render:baseRender,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:KitchenQueuePage}=await vite.ssrLoadModule('/src/pages/kitchen/KitchenQueuePage.jsx');
const {ModalProvider}=await vite.ssrLoadModule('/src/components/ui/ModalProvider.jsx');
const render=element=>baseRender(React.createElement(ModalProvider,null,element));
await vite.close();

test('cozinha React avança o preparo e não oferece confirmar entrega sem permissão',async()=>{
  let state={
    restaurant:{name:'Koi Sushi'},
    currentUser:{permissions:{kitchenQueue:true,advanceOrders:true,markOrdersServed:false,cancelOrders:false}},
    kitchenGrouping:{enabled:false,eligibleProductIds:[7]},products:[{id:7,name:'Temaki salmão',available:true}],
    orders:[{id:81,status:'new',created_at:'2026-12-25 12:00:00',updated_at:'2026-12-25 12:00:00',table_number:1,tab_code:'KOI-R01',items:[{id:91,productId:7,name:'Temaki salmão',quantity:1,options:[],note:''}]},{id:82,status:'ready',created_at:'2026-12-25 12:01:00',updated_at:'2026-12-25 12:01:00',table_number:2,tab_code:'KOI-R02',items:[{id:92,productId:7,name:'Temaki salmão',quantity:1,options:[],note:''}]}]
  };
  const calls=[];
  globalThis.fetch=async(path,options={})=>{
    const url=String(path),method=options.method||'GET';calls.push({url,method,body:options.body?JSON.parse(options.body):null});
    if(method==='PATCH'&&url.endsWith('/orders/81')){state={...state,orders:state.orders.map(order=>order.id===81?{...order,status:'preparing',updated_at:'2026-12-25 12:02:00'}:order)};return new Response(JSON.stringify({ok:true}),{status:200});}
    return new Response(JSON.stringify(state),{status:200,headers:{'content-type':'application/json'}});
  };
  const view=render(React.createElement(KitchenQueuePage,{slug:'koi-sushi',initialState:state}));
  try{
    assert.equal(screen.getAllByRole('button',{name:'Iniciar'}).length,1);
    assert.equal(screen.queryByRole('button',{name:'Entregue'}),null);
    fireEvent.click(screen.getByRole('button',{name:'Iniciar'}));
    await waitFor(()=>assert.ok(calls.some(call=>call.method==='PATCH'&&call.url.endsWith('/orders/81'))));
    assert.ok(calls.some(call=>call.method==='PATCH'&&call.body.status==='preparing'));
    assert.ok((await screen.findAllByText('Preparando')).length>=1);
  }finally{view.unmount();cleanup();}
});

test('lote parcial mantém uma ação por pedido e respeita cancelOrders',async()=>{
  const state={restaurant:{name:'Koi Sushi'},currentUser:{permissions:{kitchenQueue:true,advanceOrders:true,markOrdersServed:false,cancelOrders:false}},kitchenGrouping:{enabled:true,eligibleProductIds:[7]},products:[{id:7,name:'Temaki',available:true}],orders:[
    {id:91,status:'new',created_at:'2026-12-25 12:00:00',updated_at:'2026-12-25 12:00:00',table_number:1,tab_code:'KOI-R01',items:[{id:911,productId:7,name:'Temaki',quantity:1,options:[],note:''},{id:912,productId:8,name:'Sashimi',quantity:1,options:[],note:''}]},
    {id:92,status:'new',created_at:'2026-12-25 12:01:00',updated_at:'2026-12-25 12:01:00',table_number:2,tab_code:'KOI-R02',items:[{id:921,productId:7,name:'Temaki',quantity:1,options:[],note:''}]}
  ]};
  globalThis.fetch=async()=>new Response(JSON.stringify(state),{status:200,headers:{'content-type':'application/json','date':'Fri, 25 Dec 2026 12:02:00 GMT'}});
  const view=render(React.createElement(KitchenQueuePage,{slug:'koi-sushi',initialState:state}));
  try{
    fireEvent.click(screen.getByRole('button',{name:'Quadro'}));
    assert.equal(screen.getAllByRole('button',{name:'Iniciar'}).length,2);
    assert.equal(screen.queryByRole('button',{name:'Cancelar'}),null);
    assert.ok(screen.getByText(/Este pedido também contém itens agrupados/));
    assert.equal(screen.getByRole('heading',{name:'Novo'}).parentElement.querySelector('span').textContent,'2 pedidos');
  }finally{view.unmount();cleanup();}
});
