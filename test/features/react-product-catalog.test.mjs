import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost/'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const {render,screen,fireEvent,cleanup}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:ProductCatalogPage}=await vite.ssrLoadModule('/src/pages/menu/ProductCatalogPage.jsx');
await vite.close();

const data={categories:[{id:1,name:'Sushis'},{id:2,name:'Bebidas'}],products:[
  {id:1,name:'Salmão',category_id:1,available:1,price_cents:2500},
  {id:2,name:'Chá verde',category_id:2,available:0,price_cents:990}
]};
test('catálogo alterna visualização e combina filtros sem alterar os produtos',()=>{
  const view=render(React.createElement(ProductCatalogPage,{slug:'koi-sushi',data,onRefresh:()=>{}}));
  try{
    assert.equal(screen.getAllByRole('article').length,2);
    fireEvent.click(screen.getByRole('button',{name:'Lista'}));
    assert.equal(screen.getByRole('button',{name:'Lista'}).getAttribute('aria-pressed'),'true');
    fireEvent.change(screen.getByLabelText('Buscar produto'),{target:{value:'salmao'}});
    assert.equal(screen.getAllByRole('article').length,1);
    fireEvent.change(screen.getByLabelText('Disponibilidade'),{target:{value:'paused'}});
    assert.ok(screen.getByText('Nenhum produto encontrado com estes filtros.'));
    fireEvent.change(screen.getByLabelText('Buscar produto'),{target:{value:''}});
    fireEvent.change(screen.getByLabelText('Categoria'),{target:{value:'2'}});
    assert.ok(screen.getByRole('heading',{name:'Chá verde'}));
    fireEvent.click(screen.getByRole('button',{name:'Editar produto'}));
    assert.equal(screen.getByLabelText('Nome').value,'Chá verde');
    assert.equal(data.products.length,2);
  }finally{view.unmount();cleanup();}
});
