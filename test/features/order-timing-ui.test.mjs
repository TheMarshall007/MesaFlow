import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;
globalThis.Node=dom.window.Node;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const {render:baseRender,screen,fireEvent,waitFor,cleanup}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:Badge}=await vite.ssrLoadModule('/src/components/orders/OrderTimingBadge.jsx');
const {default:Settings}=await vite.ssrLoadModule('/src/components/settings/OrderTimingSettings.jsx');
const {requestJson}=await vite.ssrLoadModule('/src/services/api.js');
const {ModalProvider}=await vite.ssrLoadModule('/src/components/ui/ModalProvider.jsx');
await vite.close();
const render=element=>baseRender(React.createElement(ModalProvider,null,element));

test('badge indica atenção e respeita a visibilidade da casa',async()=>{
  const now=new Date();
  globalThis.fetch=async()=>new Response('{}',{headers:{'content-type':'application/json',date:now.toUTCString()}});
  await requestJson('/clock');
  const order={status:'new',updated_at:new Date(now.getTime()-6*60000).toISOString()};
  const view=render(React.createElement(Badge,{order,settings:{showElapsed:true}}));
  try{
    assert.match(screen.getByRole('timer').getAttribute('aria-label'),/Atenção/);
    view.rerender(React.createElement(ModalProvider,null,React.createElement(Badge,{order,settings:{showElapsed:false}})));
    assert.equal(screen.queryByRole('timer'),null);
  }finally{view.unmount();cleanup();}
});

test('gestor salva visibilidade e limites',async()=>{
  const calls=[];globalThis.fetch=async(path,options)=>{calls.push({path,body:JSON.parse(options.body)});return new Response('{}',{status:200});};
  const view=render(React.createElement(Settings,{slug:'koi',onRefresh:async()=>{}}));
  try{
    fireEvent.click(screen.getByLabelText('Exibir tempo nos cartões'));
    fireEvent.click(screen.getByRole('button',{name:'Salvar tempos'}));
    await waitFor(()=>assert.equal(calls.length,1));
    assert.match(calls[0].path,/order-timing$/);assert.equal(calls[0].body.showElapsed,false);
    assert.deepEqual(calls[0].body.stages.ready,{warningMinutes:3,lateMinutes:5});
  }finally{view.unmount();cleanup();}
});
