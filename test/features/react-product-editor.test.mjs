import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import React from 'react';
import {createServer} from 'vite';

const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://127.0.0.1:5173/r/koi-sushi/equipe'});
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.HTMLElement=dom.window.HTMLElement;globalThis.Node=dom.window.Node;globalThis.FormData=dom.window.FormData;globalThis.IS_REACT_ACT_ENVIRONMENT=true;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:dom.window.navigator});
const {render,screen,fireEvent,waitFor,cleanup,within}=await import('@testing-library/react');
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {default:ProductEditorDialog}=await vite.ssrLoadModule('/src/components/menu/ProductEditorDialog.jsx');
await vite.close();

const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
const product={id:7,name:'Temaki',category_id:2,description:'Salmão',kind:'menu',price_cents:2500,options:[{name:'Arroz',choices:['Normal','Integral']}],festival_eligible:1,sells_extra:0,available:0,imageUrl:'/foto-atual.webp'};

test('editor cria produto com categoria, opções, disponibilidade e elegibilidade e envia foto',async()=>{
  const calls=[];globalThis.fetch=async(path,options={})=>{calls.push({url:String(path),method:options.method,body:options.body});return calls.at(-1).url.endsWith('/image')?response({imageUrl:'/nova.webp'}):response({id:91},201);};
  const onSaved=()=>{};const view=render(React.createElement(ProductEditorDialog,{slug:'koi-sushi',product:null,categories:[{id:2,name:'Temakis'}],onClose:()=>{},onSaved}));
  try{
    fireEvent.change(screen.getByLabelText('Nome'),{target:{value:'Temaki especial'}});
    fireEvent.change(screen.getByLabelText('Categoria'),{target:{value:'2'}});
    fireEvent.change(screen.getByLabelText('Preço em reais'),{target:{value:'32.50'}});
    fireEvent.click(screen.getByRole('button',{name:'Adicionar grupo'}));
    fireEvent.change(screen.getByLabelText('Nome do grupo'),{target:{value:'Molho'}});
    fireEvent.change(screen.getAllByLabelText('Escolha 1')[0],{target:{value:'Picante'}});
    fireEvent.click(screen.getByRole('button',{name:'Adicionar escolha'}));
    fireEvent.change(screen.getByLabelText('Escolha 2'),{target:{value:'Suave'}});
    fireEvent.click(screen.getByLabelText('Disponível no cardápio'));
    fireEvent.click(screen.getByLabelText('Elegível a benefício de festival'));
    const file=new dom.window.File(['imagem'],'temaki.png',{type:'image/png'});
    fireEvent.change(screen.getByLabelText(/Foto do produto/),{target:{files:[file]}});
    fireEvent.click(screen.getByRole('button',{name:'Cadastrar produto'}));
    await waitFor(()=>assert.equal(calls.length,2));
    assert.equal(calls[0].method,'POST');assert.equal(calls[0].url,'/api/restaurants/koi-sushi/staff/products');
    const payload=JSON.parse(calls[0].body);assert.equal(payload.categoryId,2);assert.equal(payload.priceCents,3250);assert.equal(payload.available,false);assert.equal(payload.festivalEligible,true);assert.deepEqual(payload.options,[{name:'Molho',choices:['Picante','Suave']}]);
    assert.equal(calls[1].url,'/api/restaurants/koi-sushi/staff/products/91/image');assert.ok(calls[1].body instanceof dom.window.FormData);
  }finally{view.unmount();cleanup();}
});

test('editor edita produto e valida grupos e opções duplicados antes da API',async()=>{
  const calls=[];globalThis.fetch=async(path,options={})=>{calls.push({url:String(path),method:options.method,body:JSON.parse(options.body)});return response({ok:true});};
  const view=render(React.createElement(ProductEditorDialog,{slug:'koi-sushi',product,categories:[{id:2,name:'Temakis'}],onClose:()=>{},onSaved:()=>{}}));
  try{
    fireEvent.click(screen.getByRole('button',{name:'Adicionar grupo'}));
    const groups=screen.getAllByRole('group');
    fireEvent.change(within(groups[1]).getByLabelText('Nome do grupo'),{target:{value:'arroz'}});
    fireEvent.change(within(groups[1]).getByLabelText('Escolha 1'),{target:{value:'Normal'}});
    fireEvent.submit(screen.getByRole('dialog'));
    await screen.findByRole('alert');assert.equal(calls.length,0);
    fireEvent.change(within(groups[1]).getByLabelText('Nome do grupo'),{target:{value:'Molho'}});
    fireEvent.change(within(groups[1]).getByLabelText('Escolha 1'),{target:{value:'Picante'}});
    fireEvent.submit(screen.getByRole('dialog'));
    await waitFor(()=>assert.equal(calls.length,1));assert.equal(calls[0].method,'PATCH');assert.ok(calls[0].url.endsWith('/products/7'));
    assert.equal(calls[0].body.available,false);assert.equal(calls[0].body.festivalEligible,true);assert.equal(calls[0].body.sellsExtra,false);
  }finally{view.unmount();cleanup();}
});

test('upload com falha mantém diálogo para retry sem duplicar produto',async()=>{
  const calls=[];let failUpload=true;globalThis.fetch=async(path,options={})=>{const url=String(path);calls.push({url,method:options.method,body:options.body});if(url.endsWith('/image')&&failUpload){failUpload=false;return response({error:'Falha no upload'},500);}if(url.endsWith('/image'))return response({imageUrl:'/nova.webp'});return response({id:92},201);};
  const view=render(React.createElement(ProductEditorDialog,{slug:'koi-sushi',product:null,categories:[],onClose:()=>{},onSaved:()=>{}}));
  try{
    fireEvent.change(screen.getByLabelText('Nome'),{target:{value:'Produto isolado'}});fireEvent.change(screen.getByLabelText('Preço em reais'),{target:{value:'10'}});
    fireEvent.change(screen.getByLabelText(/Foto do produto/),{target:{files:[new dom.window.File(['x'],'x.png',{type:'image/png'})]}});
    fireEvent.click(screen.getByRole('button',{name:'Cadastrar produto'}));await screen.findByRole('alert');
    assert.equal(calls.filter(call=>call.method==='POST'&&!call.url.endsWith('/image')).length,1);
    fireEvent.click(screen.getByRole('button',{name:'Cadastrar produto'}));
    await waitFor(()=>assert.equal(calls.length,3));assert.equal(calls[2].method,'PATCH');assert.ok(calls[2].url.endsWith('/products/92'));
  }finally{view.unmount();cleanup();}
});

test('ações dos grupos removem escolhas e grupos pelo nome acessível',()=>{
  const view=render(React.createElement(ProductEditorDialog,{slug:'koi-sushi',product,categories:[{id:2,name:'Temakis'}],onClose:()=>{},onSaved:()=>{}}));
  try{
    fireEvent.click(screen.getByRole('button',{name:'Remover escolha 2 do grupo 1'}));
    assert.equal(screen.queryByLabelText('Escolha 2'),null);
    fireEvent.click(screen.getByRole('button',{name:'Adicionar escolha'}));
    assert.ok(screen.getByLabelText('Escolha 2'));
    fireEvent.click(screen.getByRole('button',{name:'Remover grupo'}));
    assert.ok(screen.getByText(/Sem opções configuradas/));
    fireEvent.click(screen.getByRole('button',{name:'Adicionar grupo'}));
    assert.ok(screen.getByRole('group',{name:'Grupo 1'}));
  }finally{view.unmount();cleanup();}
});
