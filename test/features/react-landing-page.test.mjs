import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi?ui=react'});
globalThis.window=dom.window;
globalThis.document=dom.window.document;
globalThis.HTMLElement=dom.window.HTMLElement;
globalThis.Node=dom.window.Node;
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const {render,screen,fireEvent,cleanup}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:RestaurantLandingPage}=await vite.ssrLoadModule('/src/pages/customer/RestaurantLandingPage.jsx');
await vite.close();

test('landing React carrega o cardápio, filtra produtos e abre o leitor QR',async()=>{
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
    await screen.findByRole('heading',{name:'Temaki salmão'});
    fireEvent.click(screen.getByRole('button',{name:'Bebidas'}));
    assert.ok(screen.getByRole('heading',{name:'Chá gelado'}));
    assert.equal(screen.queryByRole('heading',{name:'Temaki salmão'}),null);
    fireEvent.click(screen.getByRole('button',{name:'Acessar comanda'}));
    assert.ok(screen.getByRole('dialog',{name:'Abra sua comanda'}));
  }finally{view.unmount();cleanup();}
});
