import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;
globalThis.Node=dom.window.Node;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const {render,screen,fireEvent,cleanup}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:OrderQueue}=await vite.ssrLoadModule('/src/components/orders/OrderQueue.jsx');
await vite.close();
const orders=['new','preparing','ready'].map((status,index)=>({
  id:index+1,status,table_number:index+1,tab_code:'T'+index,updated_at:new Date().toISOString(),
  items:[{id:index+1,name:'Prato '+index,quantity:1,options:[]}]
}));

test('lista alterna etapas por abas e quadro preserva as três colunas',()=>{
  const props={orders,preferences:{view:'list',grouped:false,prioritizeOldest:false},onPreferencesChange:()=>{},permissions:{advanceOrders:true},onStatus:()=>{}};
  const view=render(React.createElement(OrderQueue,props));
  try{
    assert.equal(screen.getByRole('tab',{name:/Novo/}).getAttribute('aria-selected'),'true');
    assert.ok(screen.getByText('Prato 0'));
    assert.equal(screen.queryByText('Prato 1'),null);
    fireEvent.click(screen.getByRole('tab',{name:/Preparando/}));
    assert.ok(screen.getByText('Prato 1'));
    fireEvent.keyDown(screen.getByRole('tab',{name:/Preparando/}),{key:'ArrowRight'});
    assert.ok(screen.getByText('Prato 2'));
    assert.equal(screen.getByRole('tab',{name:/Pronto/}).getAttribute('aria-selected'),'true');
    view.rerender(React.createElement(OrderQueue,{...props,preferences:{...props.preferences,view:'kanban'}}));
    assert.equal(screen.queryByRole('tablist'),null);
    for(let i=0;i<3;i++)assert.ok(screen.getByText('Prato '+i));
  }finally{view.unmount();cleanup();}
});

test('fila omite cobranças sem preparo e preserva os itens mistos',()=>{
  const mixed={...orders[0],items:[{id:11,name:'Festival',quantity:1,requiresPrep:0},{id:12,name:'Temaki',quantity:2,requiresPrep:1}]};
  const financial={...orders[1],status:'new',items:[{id:13,name:'Festival infantil',quantity:1,requiresPrep:0}]};
  const view=render(React.createElement(OrderQueue,{orders:[mixed,financial],preferences:{view:'list',grouped:false,prioritizeOldest:false},onPreferencesChange:()=>{},permissions:{},onStatus:()=>{}}));
  try{
    assert.ok(screen.getByText('Temaki'));
    assert.equal(screen.queryByText('Festival'),null);
    assert.equal(screen.queryByText('Festival infantil'),null);
    assert.match(screen.getByRole('tab',{name:/Novo/}).textContent,/1/);
  }finally{view.unmount();cleanup();}
});
