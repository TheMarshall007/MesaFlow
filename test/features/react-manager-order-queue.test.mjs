import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;
globalThis.Node=dom.window.Node;globalThis.FormData=dom.window.FormData;globalThis.localStorage=dom.window.localStorage;
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
globalThis.EventSource=class {addEventListener(){} close(){}};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const {render:baseRender,screen,fireEvent,cleanup,waitFor}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:StaffOrdersPage}=await vite.ssrLoadModule('/src/pages/kitchen/StaffOrdersPage.jsx');
const {default:KitchenQueuePage}=await vite.ssrLoadModule('/src/pages/kitchen/KitchenQueuePage.jsx');
const {ModalProvider}=await vite.ssrLoadModule('/src/components/ui/ModalProvider.jsx');
await vite.close();
const render=element=>baseRender(React.createElement(ModalProvider,null,element));
const permissions={manageSettings:true,kitchenQueue:true,advanceOrders:true,markOrdersServed:true,cancelOrders:true};
const state={restaurant:{name:'Koi'},currentUser:{id:11,permissions},kitchenGrouping:{enabled:false,eligibleProductIds:[7]},products:[],orders:[
  {id:1,status:'new',table_number:1,tab_code:'A',created_at:'2026-12-25 12:00:00',updated_at:'2026-12-25 12:00:00',items:[{id:10,productId:7,name:'Temaki',quantity:1,options:[],note:''}]},
  {id:2,status:'new',table_number:2,tab_code:'B',created_at:'2026-12-25 12:01:00',updated_at:'2026-12-25 12:01:00',items:[{id:20,productId:7,name:'Temaki',quantity:1,options:[],note:''}]}
]};

test('gestor e cozinha mantêm visualizações independentes sem alterar a API',()=>{
  localStorage.clear();const calls=[];globalThis.fetch=async(...args)=>{calls.push(args);return new Response('{}');};
  const manager=render(React.createElement(StaffOrdersPage,{slug:'koi',data:state,onRefresh:async()=>{}}));
  fireEvent.click(screen.getByRole('button',{name:'Quadro'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'Agrupar iguais'}));
  fireEvent.click(screen.getByRole('button',{name:'Ordenar por espera'}));
  assert.ok(screen.getByText(/2 itens em 1 lotes/));
  manager.unmount();cleanup();
  const kitchen=render(React.createElement(KitchenQueuePage,{slug:'koi',initialState:state}));
  assert.equal(screen.getByRole('checkbox',{name:'Agrupar iguais'}).checked,false);
  assert.equal(screen.getByRole('button',{name:'Lista'}).getAttribute('aria-pressed'),'true');
  fireEvent.click(screen.getByRole('button',{name:'Quadro'}));
  fireEvent.click(screen.getByRole('button',{name:'Lista'}));
  kitchen.unmount();cleanup();
  const resumed=render(React.createElement(StaffOrdersPage,{slug:'koi',data:state,onRefresh:async()=>{}}));
  try{
    assert.equal(screen.getByRole('checkbox',{name:'Agrupar iguais'}).checked,true);
    assert.equal(screen.getByRole('button',{name:'Quadro'}).getAttribute('aria-pressed'),'true');
    assert.equal(screen.getByRole('button',{name:'Prioridade por espera ativa'}).getAttribute('aria-pressed'),'true');
    assert.equal(calls.length,0);
  }finally{resumed.unmount();cleanup();}
});

test('ações do gestor usam API de pedidos e respeitam permissões',async()=>{
  localStorage.clear();const calls=[];
  globalThis.fetch=async(path,options={})=>{calls.push({path:String(path),method:options.method,body:JSON.parse(options.body)});return new Response('{}',{status:200});};
  const view=render(React.createElement(StaffOrdersPage,{slug:'koi',data:state,onRefresh:async()=>{}}));
  try{
    fireEvent.click(screen.getAllByRole('button',{name:'Iniciar'})[0]);
    await waitFor(()=>assert.equal(calls.length,1));
    assert.match(calls[0].path,/staff\/orders\/1$/);assert.equal(calls[0].body.status,'preparing');
  }finally{view.unmount();cleanup();}
  const restricted=render(React.createElement(StaffOrdersPage,{slug:'koi',data:{...state,currentUser:{id:12,permissions:{manageSettings:true,markOrdersServed:true}}},onRefresh:async()=>{}}));
  try{
    assert.equal(screen.queryByRole('button',{name:'Iniciar'}),null);
    assert.equal(screen.queryByRole('button',{name:'Cancelar'}),null);
  }finally{restricted.unmount();cleanup();}
});
