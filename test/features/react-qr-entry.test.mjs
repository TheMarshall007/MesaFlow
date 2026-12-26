import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><head></head><body></body></html>',{url:'https://app.test/r/koi-sushi/mesa-fixa/table-token',pretendToBeVisual:true});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
globalThis.EventSource=class{addEventListener(){}close(){}};
const {render,screen,cleanup,waitFor}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:QrEntryPage}=await vite.ssrLoadModule('/src/pages/customer/QrEntryPage.jsx');
const {default:QrScannerDialog,resolveRestaurantQr}=await vite.ssrLoadModule('/src/components/customer/QrScannerDialog.jsx');
await vite.close();

test('QR fixo e físico aceitam URL da casa e domínio impresso, com destino local seguro',()=>{
  assert.equal(resolveRestaurantQr('/r/koi-sushi/mesa-fixa/fixed-token','koi-sushi'),'/r/koi-sushi/mesa-fixa/fixed-token');
  assert.equal(resolveRestaurantQr('https://qr.mesaflow.app/r/koi-sushi/cartao/card-token?src=qr','koi-sushi'),'/r/koi-sushi/cartao/card-token?src=qr');
  assert.equal(resolveRestaurantQr('/r/koi-sushi/mesa/open-tab-token','koi-sushi'),'/r/koi-sushi/mesa/open-tab-token');
  assert.equal(resolveRestaurantQr('/r/other/cartao/card-token','koi-sushi'),null);
  assert.equal(resolveRestaurantQr('https://evil.test/r/koi-sushi/cartao/card-token','koi-sushi'),'/r/koi-sushi/cartao/card-token');
  assert.equal(resolveRestaurantQr('https://evil.test/account','koi-sushi'),null);
});

test('entrada de QR resolve a API e redireciona para a comanda retornada sem exibir o token',async()=>{
  const calls=[];globalThis.fetch=async path=>{calls.push(path);const data=path.includes('/table/')?{state:'ready',customerToken:'private-customer-token'}:{error:'Comanda não encontrada'};return new Response(JSON.stringify(data),{status:path.includes('/table/')?200:404,headers:{'content-type':'application/json'}});};
  const view=render(React.createElement(QrEntryPage,{route:{kind:'tableCustomer',slug:'koi-sushi',token:'fixed-token'}}));
  try{
    await waitFor(()=>assert.equal(window.location.pathname,'/r/koi-sushi/mesa/private-customer-token'));
    assert.deepEqual(calls,['/api/public/koi-sushi/table/fixed-token','/api/public/koi-sushi/tab/private-customer-token']);
    assert.equal(document.body.textContent.includes('private-customer-token'),false);
  }finally{view.unmount();cleanup();}
});

test('cartão sem atribuição e token inválido mostram estados sem repetir tokens no texto',async()=>{
  globalThis.fetch=async()=>new Response(JSON.stringify({state:'unassigned'}),{status:200,headers:{'content-type':'application/json'}});
  const unassigned=render(React.createElement(QrEntryPage,{route:{kind:'cardCustomer',slug:'koi-sushi',token:'private-card-token'}}));
  try{await screen.findByRole('heading',{name:/ainda n.o foi atribu.do/});assert.equal(document.body.textContent.includes('private-card-token'),false);}finally{unassigned.unmount();cleanup();}
  globalThis.fetch=async()=>new Response(JSON.stringify({error:'Cartão não encontrado'}),{status:404,headers:{'content-type':'application/json'}});
  const invalid=render(React.createElement(QrEntryPage,{route:{kind:'cardCustomer',slug:'koi-sushi',token:'invalid-private-token'}}));
  try{await screen.findByRole('alert');assert.match(document.body.textContent,/Cartão não encontrado/);assert.equal(document.body.textContent.includes('invalid-private-token'),false);}finally{invalid.unmount();cleanup();}
});

test('scanner informa indisponibilidade da câmera e mantém acesso por foto',async()=>{
  dom.window.BarcodeDetector=globalThis.BarcodeDetector=class{};
  Object.defineProperty(dom.window,'isSecureContext',{configurable:true,value:true});
  Object.defineProperty(dom.window.navigator,'mediaDevices',{configurable:true,value:{getUserMedia:async()=>{const error=new Error('blocked');error.name='NotAllowedError';throw error;}}});
  const view=render(React.createElement(QrScannerDialog,{open:true,slug:'koi-sushi',onClose(){}}));
  try{
    await screen.findByText(/Acesso à câmera negado/);
    assert.ok(screen.getByLabelText(/Escolher imagem do QR/));
  }finally{view.unmount();cleanup();delete dom.window.BarcodeDetector;delete globalThis.BarcodeDetector;}
});
