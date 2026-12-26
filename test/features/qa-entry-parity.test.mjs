import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi?ui=react',pretendToBeVisual:true});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
dom.window.matchMedia=()=>({matches:true,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
const {render,screen,fireEvent,cleanup}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:RestaurantLandingPage}=await vite.ssrLoadModule('/src/pages/customer/RestaurantLandingPage.jsx');
const {default:StaffLoginPage}=await vite.ssrLoadModule('/src/pages/team/StaffLoginPage.jsx');
const {default:QrEntryPage}=await vite.ssrLoadModule('/src/pages/customer/QrEntryPage.jsx');
await vite.close();

const landing={restaurant:{slug:'koi-sushi',name:'Koi Sushi',logoUrl:'',primaryColor:'#c9a66b'},qrMode:'table',categories:[],products:[],promotions:[]};

test('landing mantém cabeçalho global em desktop e celular',async()=>{
  globalThis.fetch=async()=>new Response(JSON.stringify(landing),{status:200,headers:{'content-type':'application/json'}});
  for(const [width,height] of [[1440,900],[390,844]]){
    dom.window.innerWidth=width;dom.window.innerHeight=height;
    const view=render(React.createElement(RestaurantLandingPage,{route:{kind:'home',slug:'koi-sushi'}}));
    try{
      await screen.findByRole('heading',{name:'Os sabores da casa.'});
      assert.ok(screen.getByRole('link',{name:/Koi Sushi in\u00edcio/}));
      assert.ok(screen.getByText('Mesa digital'));
      assert.ok(screen.getByRole('link',{name:'Equipe'}));
    }finally{view.unmount();cleanup();}
  }
});

test('entrada da equipe só abre credenciais após a ação e permite retornar',()=>{
  const view=render(React.createElement(StaffLoginPage,{slug:'koi-sushi',onSuccess(){}}));
  try{
    assert.ok(screen.getByRole('button',{name:'Entrar na equipe'}));
    assert.equal(screen.queryByRole('dialog'),null);
    assert.ok(screen.getByRole('link',{name:'Voltar ao início'}));
    fireEvent.click(screen.getByRole('button',{name:'Entrar na equipe'}));
    assert.ok(screen.getByRole('dialog',{name:'Entrar na equipe'}));
    assert.ok(screen.getByLabelText('Usuário'));
    fireEvent.click(screen.getByRole('button',{name:'Fechar'}));
    assert.equal(screen.queryByRole('dialog'),null);
  }finally{view.unmount();cleanup();}
});

test('QR inválido diferencia mesa e cartão, oferece retorno e não revela tokens',async()=>{
  for(const [kind,endpoint,title,apiError,token] of [
    ['tableCustomer','/table/','Não foi possível abrir esta mesa.','QR da mesa não encontrado','secret-table-token'],
    ['cardCustomer','/card/','Não foi possível abrir este cartão.','Cartão não encontrado','secret-card-token']
  ]){
    const calls=[];
    globalThis.fetch=async path=>{calls.push(path);return new Response(JSON.stringify({error:apiError}),{status:404,headers:{'content-type':'application/json'}});};
    const view=render(React.createElement(QrEntryPage,{route:{kind,slug:'koi-sushi',token}}));
    try{
      await screen.findByRole('heading',{name:title});
      assert.equal(screen.getByRole('alert').textContent,apiError);
      assert.ok(screen.getByRole('link',{name:'Voltar ao início'}));
      assert.equal(document.body.textContent.includes(token),false);
      assert.ok(calls[0].includes(endpoint));
    }finally{view.unmount();cleanup();}
  }
});
