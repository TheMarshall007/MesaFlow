import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi/equipe'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const {render,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:PromotionEditorDialog}=await vite.ssrLoadModule('/src/components/menu/PromotionEditorDialog.jsx');
const {default:PromotionManagementPage}=await vite.ssrLoadModule('/src/pages/menu/PromotionManagementPage.jsx');
const {ModalProvider}=await vite.ssrLoadModule('/src/components/ui/ModalProvider.jsx');
await vite.close();
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
const products=[
  {id:7,name:'Temaki salmão',description:'Salmão fresco',kind:'menu',price_cents:2500,festival_eligible:1},
  {id:8,name:'Hot roll',description:'Crocante',kind:'menu',price_cents:1800,festival_eligible:0},
  {id:9,name:'Festival item',description:'',kind:'festival',price_cents:2000,festival_eligible:1},
];

test('promoção busca produtos, limita preço especial e envia programação completa',async()=>{
  const calls=[];globalThis.fetch=async(path,options={})=>{calls.push({url:String(path),method:options.method,body:JSON.parse(options.body)});return response({id:41,recalculatedItems:0},201);};
  const view=render(React.createElement(PromotionEditorDialog,{slug:'koi-sushi',promotion:null,products,onClose:()=>{},onSaved:()=>{}}));
  try{
    fireEvent.change(screen.getByLabelText('Nome'),{target:{value:'Oferta de quarta'}});
    fireEvent.change(screen.getAllByRole('spinbutton')[0],{target:{value:'30'}});
    fireEvent.change(screen.getByLabelText('Buscar produto'),{target:{value:'salmão'}});
    assert.equal(screen.getByLabelText(/Temaki salmão/).closest('label').textContent.includes('R$ 25.00'),true);
    fireEvent.click(screen.getByLabelText(/Temaki salmão/));fireEvent.submit(screen.getByRole('dialog'));
    await screen.findByRole('alert');assert.equal(calls.length,0);
    fireEvent.change(screen.getAllByRole('spinbutton')[0],{target:{value:'19.99'}});
    fireEvent.click(screen.getByLabelText('Quarta'));fireEvent.change(screen.getByLabelText('A partir de'),{target:{value:'12:30'}});
    fireEvent.submit(screen.getByRole('dialog'));await waitFor(()=>assert.equal(calls.length,1));
    assert.equal(calls[0].url,'/api/restaurants/koi-sushi/staff/promotions');assert.equal(calls[0].method,'POST');
    assert.deepEqual(calls[0].body.productIds,[7]);assert.deepEqual(calls[0].body.days,[3]);assert.equal(calls[0].body.discountPriceCents,1999);assert.equal(calls[0].body.startTime,'12:30');
  }finally{view.unmount();cleanup();}
});

test('benefício seleciona somente elegíveis, envia preço individual e edita com pausa e reativação',async()=>{
  const calls=[];globalThis.fetch=async(path,options={})=>{calls.push({url:String(path),method:options.method,body:options.body?JSON.parse(options.body):null});return response({ok:true});};
  const view=render(React.createElement(PromotionEditorDialog,{slug:'koi-sushi',promotion:null,products,onClose:()=>{},onSaved:()=>{}}));
  try{
    fireEvent.change(screen.getByLabelText('Nome'),{target:{value:'Benefício'}});fireEvent.change(screen.getByLabelText('Tipo'),{target:{value:'festival_benefit'}});
    fireEvent.change(screen.getByLabelText('Buscar produto'),{target:{value:'Hot roll'}});assert.equal(screen.queryByText(/Hot roll/),null);
    fireEvent.change(screen.getByLabelText('Buscar produto'),{target:{value:'Temaki'}});fireEvent.click(screen.getByLabelText(/Temaki salmão/));
    fireEvent.change(screen.getByLabelText('Preço para participante: Temaki salmão'),{target:{value:'25'}});fireEvent.submit(screen.getByRole('dialog'));
    await screen.findByRole('alert');assert.equal(calls.length,0);
    fireEvent.change(screen.getByLabelText('Preço para participante: Temaki salmão'),{target:{value:'10.50'}});
    fireEvent.submit(screen.getByRole('dialog'));await waitFor(()=>assert.equal(calls.length,1));
    assert.equal(calls[0].body.benefitPerGuest,2);assert.deepEqual(calls[0].body.festivalDiscountPrices,{7:1050});
  }finally{view.unmount();cleanup();}
  const promo={id:41,name:'Oferta',kind:'discount',active:true,days:[],start_time:'17:00',end_time:'23:59',starts_on:'2026-12-26',ends_on:null,productIds:[7],prices:{7:1999}};
  const toggles=[];globalThis.fetch=async(path,options={})=>{toggles.push({url:String(path),method:options.method});return response({ok:true});};
  const management=render(React.createElement(ModalProvider,null,React.createElement(PromotionManagementPage,{slug:'koi-sushi',data:{products,promotions:[promo,{...promo,id:42,name:'Pausada',active:false}]},onRefresh:()=>{}})));
  try{
    assert.match(screen.getAllByText(/Temaki salmão/)[0].closest('li').textContent,/19.99/);
    fireEvent.click(screen.getByRole('button',{name:'Pausar'}));await waitFor(()=>assert.equal(toggles.length,1));
    assert.match(toggles[0].url,/promotions\/41\/toggle/);assert.equal(toggles[0].method,'PATCH');
  }finally{management.unmount();cleanup();}
});




test('promoções alternam cards e lista e filtram por tipo e situação',()=>{
  const promotions=[
    {id:1,name:'Festival',kind:'festival_benefit',active:1,displayStatus:'live',days:[],productIds:[7],prices:{7:0}},
    {id:2,name:'Oferta',kind:'discount',active:0,displayStatus:'paused',days:[],productIds:[8],prices:{8:1000}}
  ];
  const view=render(React.createElement(ModalProvider,null,React.createElement(PromotionManagementPage,{slug:'koi-sushi',data:{products,promotions},onRefresh:()=>{}})));
  try{
    assert.equal(screen.getAllByRole('article').length,2);
    assert.ok(screen.getByText('Em vigor',{selector:'span'}).classList.contains('promotion-state-live'));
    assert.ok(screen.getByText('Pausada',{selector:'span'}).classList.contains('promotion-state-paused'));
    fireEvent.click(screen.getByRole('button',{name:'Lista'}));
    assert.equal(screen.getByRole('button',{name:'Lista'}).getAttribute('aria-pressed'),'true');
    fireEvent.change(screen.getByLabelText('Situação'),{target:{value:'live'}});
    assert.equal(screen.getAllByRole('article').length,1);
    assert.ok(screen.getByRole('heading',{name:'Festival'}));
    fireEvent.change(screen.getByLabelText('Tipo'),{target:{value:'discount'}});
    assert.ok(screen.getByText(/Nenhuma promoção encontrada/));
  }finally{view.unmount();cleanup();}
});
