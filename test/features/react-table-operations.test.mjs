import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi/equipe?ui=react'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const {render:baseRender,screen,fireEvent,waitFor,cleanup,within}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:TableOperationsPage}=await vite.ssrLoadModule('/src/pages/tabs/TableOperationsPage.jsx');
const {ModalProvider}=await vite.ssrLoadModule('/src/components/ui/ModalProvider.jsx');
const render=element=>baseRender(React.createElement(ModalProvider,null,element));
await vite.close();

const tab={id:1,table_id:1,table_number:1,code:'KOI-001',label:'Janela',status:'closed',customer_token:'customer-1',opened_at:'2026-12-25 12:00:00',closed_at:'2026-12-25 13:00:00',festival_guests:2};
function fixture(overrides={}){return {restaurant:{name:'Koi Sushi'},currentUser:{permissions:{viewOpenTabs:true,viewClosedTabs:true,openTabs:true,manageTables:true,manageSettings:true,finalizeTabs:true}},tables:[{id:1,number:1,area:'Sal?o',table_token:'fixed-1'}],tabs:[tab],orders:[],cards:[],qrSettings:{qr_mode:'table'},...overrides};}

test('mesas React mostra QR, estados vazios, acesso de configuração e histórico filtrável com consulta da comanda',async()=>{
  let settingsOpens=0;const onSettings=()=>{settingsOpens+=1;};let data=fixture();const view=render(React.createElement(TableOperationsPage,{slug:'koi-sushi',data,onRefresh:async()=>{},onSettings}));
  try{
    assert.ok(screen.getByAltText('QR fixo da Mesa 1'));
    assert.ok(screen.getByText('Nenhuma comanda aberta.'));
    const qrButton=screen.getByRole('button',{name:'Configurar QR da mesa 1'});
    qrButton.focus();
    assert.equal(document.activeElement,qrButton);
    fireEvent.click(qrButton);
    assert.equal(settingsOpens,1);
    assert.ok(screen.getByRole('button',{name:'Configurações de QR'}));
    const filter=screen.getByPlaceholderText('Ex.: mesa 4');
    fireEvent.change(filter,{target:{value:'n?o existe'}});
    assert.ok(screen.getByText('Nenhuma comanda corresponde ao filtro.'));
    fireEvent.change(filter,{target:{value:'KOI-001'}});
    fireEvent.click(screen.getByRole('button',{name:'Ver comanda'}));
    assert.ok(screen.getByRole('dialog',{name:'Comanda da mesa 1'}));
    assert.ok(screen.getByText('Ainda não há pedidos nesta comanda.'));
  }finally{view.unmount();cleanup();}
});

test('fechamento revisa pedido pendente antes de enviar confirmação de encerramento',async()=>{
  const calls=[];globalThis.fetch=async(path,options={})=>{calls.push({path:String(path),method:options.method,body:options.body?JSON.parse(options.body):null});return new Response(JSON.stringify({warning:'Comanda encerrada.'}),{status:200,headers:{'content-type':'application/json'}});};
  const data=fixture({tabs:[{...tab,status:'open',closed_at:null}],currentUser:{permissions:{viewOpenTabs:true,viewClosedTabs:true,openTabs:true,manageTables:true,manageSettings:true,finalizeTabs:true,resolveCloseOrders:true,markOrdersServed:true}},orders:[{id:77,tab_id:1,status:'ready',items:[{id:770,name:'Temaki',quantity:1,note:''}]}]});
  const view=render(React.createElement(TableOperationsPage,{slug:'koi-sushi',data,onRefresh:async()=>{}}));
  try{
    fireEvent.click(screen.getByRole('button',{name:'Finalizar comanda'}));
    const dialog=await screen.findByRole('dialog',{name:'Revise os pedidos pendentes'});
    assert.ok(screen.getByText('Pedido #77'));
    assert.equal(within(dialog).getByRole('button',{name:'Finalizar comanda'}).disabled,true);
    fireEvent.click(screen.getByRole('button',{name:'Manter pendente'}));
    await waitFor(()=>assert.equal(screen.getByRole('button',{name:'Finalizar comanda'}).disabled,false));
    fireEvent.click(within(dialog).getByRole('button',{name:'Finalizar comanda'}));
    await waitFor(()=>assert.ok(calls.some(call=>call.method==='PATCH'&&call.path.endsWith('/tab'))));
    assert.ok(calls.some(call=>call.method==='POST'&&call.path.endsWith('/tab-pending')&&call.body.action==='keep'));
    assert.ok(dialog);
  }finally{view.unmount();cleanup();}
});

test('detalhes em Mesas exibem total com desconto e cortesia da API',()=>{
  const data=fixture({orders:[{id:88,tab_id:1,status:'served',items:[
    {id:880,name:'Temaki',quantity:3,unitPriceCents:1500,promoFreeQuantity:1,promoDiscountQuantity:1,promoDiscountPriceCents:1000}
  ]}]});
  const view=render(React.createElement(TableOperationsPage,{slug:'koi-sushi',data,onRefresh:async()=>{}}));
  try{
    fireEvent.click(screen.getByRole('button',{name:'Ver comanda'}));
    const dialog=screen.getByRole('dialog',{name:'Comanda da mesa 1'});
    assert.match(dialog.textContent,/25,00/);
  }finally{view.unmount();cleanup();}
});
