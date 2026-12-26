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

test('atendimento percorre as fases automáticas e retoma ao retornar à seção',async t=>{
  const landing={restaurant:{slug:'koi-sushi',name:'Koi Sushi',logoUrl:'',primaryColor:'#c9a66b'},qrMode:'table',categories:[],products:[],promotions:[]};
  globalThis.fetch=async()=>new Response(JSON.stringify(landing),{status:200,headers:{'content-type':'application/json'}});
  const observers=[];
  const OriginalObserver=dom.window.IntersectionObserver;
  const MockObserver=class{
    constructor(callback){this.callback=callback;observers.push(this);}
    observe(){}
    disconnect(){}
    setVisible(isIntersecting){this.callback([{isIntersecting}]);}
  };
  dom.window.IntersectionObserver=MockObserver;globalThis.IntersectionObserver=MockObserver;
  reducedMotion=false;
  const view=render(React.createElement(RestaurantLandingPage,{route:{kind:'home',slug:'koi-sushi'}}));
  try{
    await screen.findByText('Solicitar atendimento');await waitFor(()=>assert.ok(observers.length));
    t.mock.timers.enable({apis:['setTimeout','setInterval','Date']});
    const observer=observers.at(-1),demo=document.querySelector('[data-service-demo]'),button=demo.querySelector('.service-demo-button');
    act(()=>observer.setVisible(true));
    assert.equal(demo.dataset.serviceCycle,'1');
    act(()=>t.mock.timers.tick(3000));
    assert.equal(demo.dataset.serviceCycle,'1');assert.equal(button.tagName,'DIV');
    act(()=>t.mock.timers.tick(9200));
    assert.equal(button.textContent,'Chamado enviado · aguardando atendimento');
    act(()=>t.mock.timers.tick(2800));
    assert.equal(button.textContent,'Atendente a caminho');
    act(()=>t.mock.timers.tick(2800));
    assert.equal(button.textContent,'Atendimento concluído');
    act(()=>observer.setVisible(false));
    assert.equal(button.textContent,'Solicitar atendimento','sair da seção deve limpar o estado anterior');
    act(()=>observer.setVisible(true));
    assert.equal(demo.dataset.serviceCycle,'2','retornar à seção deve iniciar uma nova prévia');
  }finally{
    view.unmount();cleanup();dom.window.IntersectionObserver=OriginalObserver;globalThis.IntersectionObserver=OriginalObserver;t.mock.timers.reset();
  }
});
