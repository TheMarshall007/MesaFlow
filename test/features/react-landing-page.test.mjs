import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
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
let reducedMotion=false;
dom.window.matchMedia=query=>({matches:query==='(prefers-reduced-motion: reduce)'&&reducedMotion,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
const {render,screen,fireEvent,within,cleanup,act,waitFor}=await import('@testing-library/react');
const landingCss=await readFile(new URL('../../client/src/styles/customer/landing.css',import.meta.url),'utf8');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:RestaurantLandingPage}=await vite.ssrLoadModule('/src/pages/customer/RestaurantLandingPage.jsx');
await vite.close();

test('landing React preserva a narrativa, os telefones demonstrativos e abre o leitor QR',async()=>{
  const landing={
    restaurant:{slug:'koi-sushi',name:'Koi Sushi',logoUrl:'',primaryColor:'#c9a66b'},qrMode:'table',
    categories:[{id:1,name:'Temakis',sort_order:1},{id:2,name:'Bebidas',sort_order:2}],
    products:[
      {id:7,category_id:1,name:'Temaki salmão',description:'Salmão fresco',kind:'menu',price_cents:3290,imageUrl:''},
      {id:8,category_id:2,name:'Chá gelado',description:'Chá da casa',kind:'menu',price_cents:900,imageUrl:''},
      {id:9,category_id:2,name:'Festival',description:'Festival da casa',kind:'festival',price_cents:8990,imageUrl:'/assets/festival.jpg'},
      {id:10,category_id:1,name:'A la carte',description:'Prato individual',kind:'menu',price_cents:2990,imageUrl:'/assets/a-la-carte.jpg'}
    ],promotions:[]
  };
  globalThis.fetch=async()=>new Response(JSON.stringify(landing),{status:200,headers:{'content-type':'application/json'}});
  const view=render(React.createElement(RestaurantLandingPage,{route:{kind:'home',slug:'koi-sushi'}}));
  try{
    await screen.findAllByRole('heading',{name:'Temaki salmão'});
    assert.ok(screen.getByRole('heading',{name:'Sinta-se em casa.'}));
    assert.ok(screen.getByRole('heading',{name:'Feito na cozinha da casa.'}));
    const modes=document.querySelector('#service-modes'),modeCards=modes.querySelectorAll('.story-mode');
    assert.equal(modes.querySelector('.story-modes').parentElement,modes.querySelector('.story-section-inner'),'cartões de modalidade devem ocupar a coluna direita do grid, fora da coluna de texto');
    assert.deepEqual([...modeCards].map(card=>card.querySelector('.story-mode-label').textContent),['À la carte','Festival']);
    assert.equal(modeCards[0].querySelector('.story-mode-photo').getAttribute('src'),'/assets/a-la-carte.jpg','prévia à la carte deve preservar sua imagem');
    assert.equal(modeCards[1].querySelector('.story-mode-photo').getAttribute('src'),'/assets/festival.jpg','prévia festival deve preservar sua imagem');
    assert.equal(document.querySelectorAll('.demo-phone').length,3);
    assert.equal(document.querySelector('.service-demo-button').textContent,'Solicitar atendimento');assert.equal(screen.queryByRole('button',{name:'Solicitar atendimento'}),null);
    const serviceSection=document.querySelector('#request-service'),serviceVisual=serviceSection.querySelector('.story-service-visual');
    assert.equal(serviceVisual.parentElement,serviceSection.querySelector('.story-section-inner'),'arte do atendimento deve ocupar a coluna visual fora do texto');
    assert.ok(serviceVisual.hasAttribute('data-story-reveal'),'arte do atendimento deve revelar como na landing legada');
    assert.match(landingCss,/\.story-section--editorial:has\(>\.story-section-inner>\.service-demo\) \.service-demo\{grid-column:2;grid-row:2/,'controles do atendimento devem permanecer à direita no desktop');
    assert.match(landingCss,/\.story-section--editorial:has\(>\.story-section-inner>\.service-demo\) \.story-service-visual\{grid-column:1;grid-row:1 \/ span 2/,'arte do atendimento deve ficar à esquerda no desktop');
    const fullMenu=document.querySelector('.landing-full-menu'),catalogue=within(fullMenu);
    assert.equal(fullMenu.querySelectorAll('.demo-product-card').length,4,'Destaques deve mostrar todos os produtos');
    fireEvent.click(catalogue.getByRole('button',{name:'Detalhes de Temaki salmão'}));
    assert.ok(catalogue.getByRole('region',{name:'Detalhes do produto'}));
    assert.match(catalogue.getByText(/Para pedir este item/).textContent,/QR Code/);
    fireEvent.click(catalogue.getByRole('button',{name:/Voltar ao cardápio/}));
    fireEvent.click(catalogue.getByRole('button',{name:'Bebidas'}));
    assert.equal(fullMenu.querySelectorAll('.demo-product-card').length,2,'categoria deve filtrar os produtos');
    assert.ok(catalogue.getByRole('heading',{name:'Bebidas'}));
    fireEvent.click(catalogue.getByRole('button',{name:'Destaques'}));
    assert.equal(fullMenu.querySelectorAll('.demo-product-card').length,4);
    fireEvent.click(screen.getAllByRole('button',{name:'Bebidas'})[0]);
    assert.ok(screen.getAllByRole('heading',{name:'Chá gelado'}).length);
    const serviceButton=document.querySelector('.service-demo-button');
    assert.equal(serviceButton.tagName,'DIV');assert.equal(serviceButton.getAttribute('aria-hidden'),'true');
    const illustration=document.querySelector('[data-story-layer]');
    fireEvent.error(illustration);
    assert.equal(illustration.isConnected,false,'ilustração indisponível deve ser removida sem deixar espaço vazio');
    fireEvent.click(screen.getAllByRole('button',{name:'Acessar minha comanda'})[0]);
    assert.ok(screen.getByRole('dialog',{name:'Abra sua comanda'}));
  }finally{view.unmount();cleanup();}
});

test('landing React navega ao catálogo sem rolagem animada quando movimento reduzido está ativo',async()=>{
  reducedMotion=true;
  const landing={restaurant:{slug:'koi-sushi',name:'Koi Sushi',logoUrl:'',primaryColor:'#c9a66b'},qrMode:'table',categories:[],products:[],promotions:[]};
  globalThis.fetch=async()=>new Response(JSON.stringify(landing),{status:200,headers:{'content-type':'application/json'}});
  const scroll=dom.window.HTMLElement.prototype.scrollIntoView;
  let scrollOptions;
  dom.window.HTMLElement.prototype.scrollIntoView=function(options){if(this.id==='landing-catalogue')scrollOptions=options;};
  const view=render(React.createElement(RestaurantLandingPage,{route:{kind:'home',slug:'koi-sushi'}}));
  try{
    const catalogueButton=await view.findByRole('button',{name:'Conheça o cardápio'});
    fireEvent.click(catalogueButton);
    assert.deepEqual(scrollOptions,{behavior:'auto',block:'start'});
    assert.equal(document.querySelector('[data-service-demo]').dataset.serviceCycle,'0','movimento reduzido não inicia a animação automática');
    const serviceLabel=document.querySelector('.service-demo-button');
    assert.equal(serviceLabel.tagName,'DIV');
    assert.equal(document.querySelector('[data-service-demo]').dataset.serviceCycle,'0');
    assert.match(document.querySelector('.service-demo-status').textContent,/nenhum chamado real (?:será|foi) enviado/i);
  }finally{
    view.unmount();cleanup();dom.window.HTMLElement.prototype.scrollIntoView=scroll;reducedMotion=false;
  }
});
