import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi/equipe?ui=react'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:CallsPage}=await vite.ssrLoadModule('/src/pages/service/CallsPage.jsx');
const {default:StaffOverviewPage}=await vite.ssrLoadModule('/src/pages/service/StaffOverviewPage.jsx');
await vite.close();

const state={restaurant:{name:'Koi Sushi'},currentUser:{permissions:{manageCalls:true,manageArrivals:true,placeOrders:true}},tabs:[{id:10,table_id:1,table_number:4,code:'KOI-4',customer_token:'token-4',status:'open',festival_guests:2,opened_at:'2026-12-26 12:00:00',label:'Janela'}],arrivals:[{id:5,table_number:4,tab_code:'KOI-4',arrived_at:'2026-12-26 12:01:00'}],calls:[{id:21,tab_id:10,table_number:4,tab_code:'KOI-4',status:'open',created_at:'2026-12-26 12:02:00',message:'Preciso de ajuda'},{id:22,tab_id:10,table_number:4,tab_code:'KOI-4',status:'claimed',claimed_name:'Ana',created_at:'2026-12-26 12:03:00',message:'Conta'},{id:23,tab_id:10,table_number:4,tab_code:'KOI-4',status:'done',created_at:'2026-12-26 11:00:00',message:'Concluído'}],orders:[{id:50,tab_id:10,table_number:4,tab_code:'KOI-4',status:'new',items:[{quantity:1,name:'Temaki',price_cents:1200}]}],categories:[{id:1,name:'Temakis'}],products:[{id:7,category_id:1,name:'Temaki salmão',description:'',available:true,price_cents:1200,options:[{name:'Tamanho',choices:['Regular','Grande']}]}]};

test('atendimento mostra chegadas com data, chamados ativos e concluídos, e restringe ações por permissão',()=>{
  const actions=[];const view=render(React.createElement(CallsPage,{slug:'koi-sushi',data:state,onAction:(item,action)=>actions.push([item.id,action]),onRefresh:async()=>{}}));
  try{
    assert.match(document.body.textContent,/Chegou agora/);assert.match(document.body.textContent,/Concluídos recentemente/);assert.match(document.body.textContent,/26\/12\/2026, 08:00:00/);
    fireEvent.click(screen.getAllByRole('button',{name:'Assumir'})[0]);fireEvent.click(screen.getAllByRole('button',{name:'Concluir'})[0]);fireEvent.click(screen.getByRole('button',{name:'Registrar atendimento'}));
    assert.deepEqual(actions,[[21,'claim'],[21,'done'],[5,'arrival-done']]);
    fireEvent.click(screen.getAllByRole('button',{name:'Ver comanda'})[0]);assert.ok(screen.getByRole('dialog',{name:/Comanda da mesa 4/}));
  }finally{view.unmount();cleanup();}
});

test('visão geral inclui fila de pedidos recentes',()=>{
  const view=render(React.createElement(StaffOverviewPage,{data:state,onView:()=>{},onAction:()=>{}}));
  try{assert.match(document.body.textContent,/Pedidos recentes/);assert.match(document.body.textContent,/Pedido #50/);assert.match(document.body.textContent,/Ver cozinha/);}finally{view.unmount();cleanup();}
});

test('ações de assumir e concluir dependem da permissão de chamados',()=>{
  const view=render(React.createElement(CallsPage,{slug:'koi-sushi',data:{...state,currentUser:{permissions:{placeOrders:true}}},onAction:()=>{},onRefresh:async()=>{}}));
  try{assert.equal(screen.queryByRole('button',{name:'Assumir'}),null);assert.equal(screen.queryByRole('button',{name:'Concluir'}),null);assert.equal(screen.getAllByRole('button',{name:'Ver comanda'}).length,3);}finally{view.unmount();cleanup();}
});

test('lançamento de pedidos depende da permissão placeOrders',()=>{
  const view=render(React.createElement(CallsPage,{slug:'koi-sushi',data:{...state,currentUser:{permissions:{manageCalls:true,manageArrivals:true,placeOrders:false}}},onAction:()=>{},onRefresh:async()=>{}}));
  try{assert.equal(screen.queryByRole('button',{name:'Lançar pedido'}),null);assert.ok(screen.getByRole('button',{name:'Assumir'}));}finally{view.unmount();cleanup();}
});

test('chamado assumido permite lançar pedido configurado e enviar à cozinha',async()=>{
  const requests=[];globalThis.fetch=async(path,options={})=>{const url=String(path);requests.push({url,method:options.method||'GET',body:options.body?JSON.parse(options.body):null});if(url.endsWith('/estimate'))return new Response(JSON.stringify({totalCents:2400,items:[{lineTotalCents:2400,freeQuantity:0}]}),{status:200,headers:{'content-type':'application/json'}});if(url.endsWith('/orders'))return new Response(JSON.stringify({id:60}),{status:201,headers:{'content-type':'application/json'}});return new Response(JSON.stringify(state),{status:200,headers:{'content-type':'application/json'}});};
  let refreshed=0;const view=render(React.createElement(CallsPage,{slug:'koi-sushi',data:state,onAction:()=>{},onRefresh:async()=>{refreshed++;}}));
  try{
    fireEvent.click(screen.getByRole('button',{name:'Lançar pedido'}));
    fireEvent.change(screen.getByPlaceholderText('Ex.: uramaki sushi ou temaki'),{target:{value:'temaki'}});
    view.rerender(React.createElement(CallsPage,{slug:'koi-sushi',data:{...state,calls:[...state.calls,{id:24,tab_id:10,table_number:4,tab_code:'KOI-4',status:'open',created_at:'2026-12-26 12:04:00',message:'Atualização'}]},onAction:()=>{},onRefresh:async()=>{refreshed++;}}));
    assert.equal(screen.getByPlaceholderText('Ex.: uramaki sushi ou temaki').value,'temaki');
    fireEvent.change(screen.getByPlaceholderText('Ex.: uramaki sushi ou temaki'),{target:{value:''}});
    fireEvent.change(screen.getByLabelText('Tamanho'),{target:{value:'Grande'}});fireEvent.click(screen.getByRole('button',{name:'Adicionar'}));
    await waitFor(()=>assert.ok(requests.some(request=>request.url.endsWith('/estimate'))));
    fireEvent.change(screen.getByPlaceholderText('Observação para a cozinha (opcional)'),{target:{value:'Sem cebolinha'}});
    await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Enviar à cozinha'}).disabled,false));
    fireEvent.click(screen.getByRole('button',{name:'Enviar à cozinha'}));
    await waitFor(()=>assert.equal(refreshed,1));
    const sent=requests.find(request=>request.url.endsWith('/orders'));assert.equal(sent.body.tabId,10);assert.equal(sent.body.items[0].options[0].value,'Grande');assert.equal(sent.body.items[0].note,'Sem cebolinha');
  }finally{view.unmount();cleanup();}
});
