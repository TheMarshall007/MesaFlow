import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi?ui=react',pretendToBeVisual:true});
globalThis.window=dom.window;
globalThis.document=dom.window.document;
globalThis.HTMLElement=dom.window.HTMLElement;
globalThis.Node=dom.window.Node;
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
dom.window.matchMedia=()=>({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
const {render,screen,fireEvent,within,cleanup}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:RestaurantLandingPage}=await vite.ssrLoadModule('/src/pages/customer/RestaurantLandingPage.jsx');
await vite.close();

test('landing React preserva a narrativa, os telefones demonstrativos e abre o leitor QR',async()=>{
  const landing={
    restaurant:{slug:'koi-sushi',name:'Koi Sushi',logoUrl:'',primaryColor:'#c9a66b'},qrMode:'table',
    categories:[{id:1,name:'Temakis',sort_order:1},{id:2,name:'Bebidas',sort_order:2}],
    products:[
      {id:7,category_id:1,name:'Temaki salmão',description:'Salmão fresco',kind:'menu',price_cents:3290,imageUrl:''},
      {id:8,category_id:2,name:'Chá gelado',description:'Chá da casa',kind:'menu',price_cents:900,imageUrl:''}
    ],promotions:[]
  };
  globalThis.fetch=async()=>new Response(JSON.stringify(landing),{status:200,headers:{'content-type':'application/json'}});
  const view=render(React.createElement(RestaurantLandingPage,{route:{kind:'home',slug:'koi-sushi'}}));
  try{
    await screen.findAllByRole('heading',{name:'Temaki salmão'});
    assert.ok(screen.getByRole('heading',{name:'Sinta-se em casa.'}));
    assert.ok(screen.getByRole('heading',{name:'Feito na cozinha da casa.'}));
    assert.equal(document.querySelectorAll('.demo-phone').length,3);
    assert.ok(screen.getByRole('button',{name:'Solicitar atendimento'}));
    const fullMenu=document.querySelector('.landing-full-menu'),catalogue=within(fullMenu);
    assert.equal(fullMenu.querySelectorAll('.demo-product-card').length,2,'Destaques deve mostrar todos os produtos');
    fireEvent.click(catalogue.getByRole('button',{name:'Detalhes de Temaki salmão'}));
    assert.ok(catalogue.getByRole('region',{name:'Detalhes do produto'}));
    assert.match(catalogue.getByText(/Para pedir este item/).textContent,/QR Code/);
    fireEvent.click(catalogue.getByRole('button',{name:/Voltar ao cardápio/}));
    fireEvent.click(catalogue.getByRole('button',{name:'Bebidas'}));
    assert.equal(fullMenu.querySelectorAll('.demo-product-card').length,1,'categoria deve filtrar os produtos');
    assert.ok(catalogue.getByRole('heading',{name:'Bebidas'}));
    fireEvent.click(catalogue.getByRole('button',{name:'Destaques'}));
    assert.equal(fullMenu.querySelectorAll('.demo-product-card').length,2);
    fireEvent.click(screen.getAllByRole('button',{name:'Bebidas'})[0]);
    assert.ok(screen.getAllByRole('heading',{name:'Chá gelado'}).length);
    const serviceButton=document.querySelector('.service-demo-button'),progress=document.querySelector('.service-demo-progress');
    const cycleBefore=Number(serviceButton.closest('[data-service-demo]').dataset.serviceCycle);
    fireEvent.click(serviceButton);
    assert.equal(Number(serviceButton.closest('[data-service-demo]').dataset.serviceCycle),cycleBefore+1,'clicar deve reiniciar o ciclo completo');
    assert.equal(progress.getAttribute('aria-valuenow'),'0','clicar deve reiniciar o ciclo completo');
    const illustration=document.querySelector('[data-story-layer]');
    fireEvent.error(illustration);
    assert.equal(illustration.isConnected,false,'ilustração indisponível deve ser removida sem deixar espaço vazio');
    fireEvent.click(screen.getAllByRole('button',{name:'Acessar minha comanda'})[0]);
    assert.ok(screen.getByRole('dialog',{name:'Abra sua comanda'}));
  }finally{view.unmount();cleanup();}
});
