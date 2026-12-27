import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost/r/koi/mesa/token'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Node:dom.window.Node,FormData:dom.window.FormData,IS_REACT_ACT_ENVIRONMENT:true});
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
let stream;
globalThis.EventSource=class {
  constructor(){this.listeners={};stream=this;}
  addEventListener(name,fn){this.listeners[name]=fn;}
  close(){}
};
const {render,screen,fireEvent,waitFor,cleanup,act,within}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:Page}=await vite.ssrLoadModule('/src/pages/customer/CustomerOrderingPage.jsx');
const {completedCallDelay}=await vite.ssrLoadModule('/src/services/customer/customer-ui.js');
await vite.close();

function fixture(){
  return {
    restaurant:{slug:'koi',name:'Koi',primaryColor:'#c9a66b'},
    tab:{id:1,code:'K-04',tableNumber:4,status:'open',festivalGuests:2},
    qr:{show_menu:1,show_prices:1,show_items:1,show_total:1,allow_orders:1,allow_calls:1},
    categories:[{id:1,name:'Bebidas'}],
    products:[{id:7,category_id:1,name:'Refrigerante',description:'Gelado',price_cents:900,showPrice:true,options:[{name:'Serviço',choices:['Com gelo e limão','Sem gelo']}]}],
    promotions:[{id:1,name:'Festival da casa',kind:'festival_benefit',benefit_per_guest:2,productIds:[7],start_time:'10:00',end_time:'23:00'}],
    orders:[],totalCents:0,call:null
  };
}
const response=data=>new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});

test('personaliza, revisa e envia; comanda e promoção usam o diálogo compartilhado',async()=>{
  let customer=fixture();const calls=[];
  globalThis.fetch=async(path,options={})=>{
    const url=String(path),body=options.body?JSON.parse(options.body):null;calls.push({url,body});
    if(url.endsWith('/estimate'))return response({totalCents:1800,items:[{lineTotalCents:1800}]});
    if(url.endsWith('/orders')){customer={...customer,totalCents:1800,orders:[{id:41,status:'new',items:[{id:9,name:'Refrigerante',quantity:2,unitPriceCents:900,options:body.items[0].options}]}]};return response(customer);}
    return response(customer);
  };
  const view=render(React.createElement(Page,{route:{slug:'koi',token:'token'}}));
  try{
    await screen.findByRole('heading',{name:'Sabores da casa.'});
    fireEvent.click(screen.getByRole('button',{name:'Ver promoção'}));
    let dialog=screen.getByRole('dialog',{name:'Festival da casa'});
    assert.ok(within(dialog).getByText('2 benefício(s) por participante'));
    fireEvent.click(within(dialog).getByRole('button',{name:'Fechar'}));
    fireEvent.click(screen.getAllByRole('button',{name:'Adicionar Refrigerante'})[0]);
    dialog=screen.getByRole('dialog',{name:'Refrigerante'});
    fireEvent.change(within(dialog).getByLabelText('Serviço'),{target:{value:'Sem gelo'}});
    fireEvent.change(within(dialog).getByLabelText('Observação opcional'),{target:{value:'Limão separado'}});
    fireEvent.click(within(dialog).getByRole('button',{name:'Aumentar quantidade'}));
    fireEvent.click(within(dialog).getByRole('button',{name:'Adicionar ao carrinho'}));
    await waitFor(()=>assert.ok(calls.some(c=>c.url.endsWith('/estimate'))));
    fireEvent.click(screen.getByRole('button',{name:'Ver pedido'}));
    dialog=screen.getByRole('dialog',{name:'Seu pedido'});
    await waitFor(()=>assert.equal(within(dialog).getByRole('button',{name:'Enviar pedido à cozinha'}).disabled,false));
    fireEvent.click(within(dialog).getByRole('button',{name:'Enviar pedido à cozinha'}));
    await waitFor(()=>assert.ok(calls.some(c=>c.url.endsWith('/orders'))));
    assert.deepEqual(calls.find(c=>c.url.endsWith('/orders')).body.items,[{productId:7,quantity:2,options:[{group:'Serviço',value:'Sem gelo'}],note:'Limão separado'}]);
    fireEvent.click(screen.getByRole('button',{name:'Minha comanda'}));
    dialog=screen.getByRole('dialog',{name:'Minha comanda'});
    assert.ok(within(dialog).getByText('Pedido #41'));
    assert.ok(within(dialog).getByText('Novo'));
  }finally{view.unmount();cleanup();}
});

test('chamado sem mensagem e atualização visual por evento',async()=>{
  let customer=fixture();const calls=[];
  globalThis.fetch=async(path,options={})=>{
    const url=String(path);calls.push({url,body:options.body?JSON.parse(options.body):null});
    if(url.endsWith('/calls')){customer={...customer,call:{id:5,status:'open'}};return response(customer.call);}
    return response(customer);
  };
  const view=render(React.createElement(Page,{route:{slug:'koi',token:'token'}}));
  try{
    await screen.findByRole('button',{name:/Atendimento/});
    fireEvent.click(screen.getByRole('button',{name:/Atendimento/}));
    const dialog=screen.getByRole('dialog',{name:'Chamar garçom'});
    fireEvent.click(within(dialog).getByRole('button',{name:'Chamar garçom'}));
    await screen.findByText('A equipe recebeu seu chamado.');
    assert.ok(calls.some(c=>c.url.endsWith('/calls')));
    customer={...customer,call:{id:5,status:'claimed'}};
    await act(async()=>stream.listeners.call_changed());
    await screen.findByText('Um garçom está indo até sua mesa.');
    customer={...customer,call:{id:5,status:'done',updated_at:new Date().toISOString()}};
    await act(async()=>stream.listeners.call_changed());
    await screen.findByText('Atendimento finalizado.');
  }finally{view.unmount();cleanup();}
});

test('conclusão permanece visível por até 15 segundos',()=>{
  const now=Date.parse('2026-12-26T10:00:00Z');
  assert.equal(completedCallDelay({status:'done',updated_at:'2026-12-26 10:00:00'},now+5000),10000);
  assert.equal(completedCallDelay({status:'done',updated_at:'2026-12-26 10:00:00'},now+16000),0);
  assert.equal(completedCallDelay({status:'claimed'},now),null);
});

test('comanda explica a cortesia e a economia do festival',async()=>{
  const customer=fixture();
  customer.orders=[{id:1,status:'new',items:[{id:1,name:'Temaki salmão',quantity:7,unitPriceCents:3290,promoFreeQuantity:4,promoDiscountQuantity:0,promotionName:'Festival da casa'},{id:2,name:'Chá verde',quantity:2,unitPriceCents:790,originalUnitPriceCents:990,promotionName:'Pausa para o chá'}]}];
  customer.totalCents=11450;
  globalThis.fetch=async()=>response(customer);
  const view=render(React.createElement(Page,{route:{slug:'koi',token:'token'}}));
  try{
    await screen.findByRole('button',{name:'Minha comanda'});
    fireEvent.click(screen.getByRole('button',{name:'Minha comanda'}));
    const dialog=screen.getByRole('dialog',{name:'Minha comanda'});
    assert.ok(within(dialog).getByText('Festival da casa'));assert.ok(within(dialog).getByText('Pausa para o chá'));
    assert.ok(within(dialog).getByText(/4 de 7 como cortesia/));
    assert.ok(within(dialog).getByText('Total dos pedidos'));assert.ok(within(dialog).getByText('Total da comanda'));
    assert.deepEqual([...dialog.querySelector('.customer-item-prices').children].map(node=>node.tagName),['S','SMALL','B']);
  }finally{view.unmount();cleanup();}
});
