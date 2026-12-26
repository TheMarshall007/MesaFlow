import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createCustomerOrderingFeature} from '../../public/features/menu/customer-ordering.js';

test('cliente legado preserva o carrinho e bloqueia envio até a estimativa recuperar',async()=>{
  const dom=new JSDOM('<!doctype html><header><a class="wordmark"></a><span id="service-label"></span></header><div id="app"></div>',{url:'http://localhost/r/koi-sushi/mesa/token'});
  const {document}=dom.window;
  dom.window.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','');};
  dom.window.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open');};
  const customer={restaurant:{name:'Koi Sushi',primaryColor:'#c9a66b'},tab:{code:'KOI-1',area:'Salão',tableNumber:1,label:'Mesa 1',festivalGuests:0},qr:{allow_orders:1,allow_calls:0},categories:[{id:1,name:'Temakis'}],products:[{id:7,category_id:1,name:'Temaki',description:'',kind:'menu',price_cents:1200,festival_eligible:true,options:[{name:'Tamanho',choices:['Regular','Grande']}]}],promotions:[],orders:[],call:null};
  const cart=new Map();let estimates=0,orderPosts=0;
  const feature=createCustomerOrderingFeature({app:document.querySelector('#app'),getSlug:()=> 'koi-sushi',getTabCode:()=> 'token',getCustomer:()=>customer,setCustomer:()=>{},setPortalKind:()=>{},cart,api:async(path,options={})=>{
    if(options.method==='POST'&&path.endsWith('/estimate')){estimates++;if(estimates<=2)throw new Error('Estimativa indisponível');return {totalCents:1200,items:[{lineTotalCents:1200,freeQuantity:0}]};}
    if(options.method==='POST'&&path.endsWith('/orders')){orderPosts++;throw new Error('Falha ao enviar');}
    return customer;
  },notify:()=>{},esc:value=>String(value??''),money:value=>`R$ ${(value/100).toFixed(2)}`,statusLabel:{},applyBrandTheme:()=>{},setHeaderContext:()=>{},syncCustomerCall:()=>{},connectCustomerCallStream:()=>{},itemTotal:()=>0});
  globalThis.document=document;
  try{
    await feature.loadCustomer();
    const select=document.querySelector('[data-option]');
    assert.ok(select,document.querySelector('#app').innerHTML);
    assert.equal(select.value,'Regular','a primeira opção fica selecionada como no React');
    document.querySelector('[data-add]').click();
    await new Promise(resolve=>setTimeout(resolve,0));
    feature.showCartDialog();
    await new Promise(resolve=>setTimeout(resolve,0));
    const dialog=document.querySelector('dialog');
    assert.match(dialog.querySelector('[data-estimate-error]').textContent,/Estimativa indisponível/);
    assert.equal(dialog.querySelector('#send-order').disabled,true);
    dialog.querySelector('[data-estimate-retry]').click();
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.equal(dialog.querySelector('#send-order').disabled,false);
    await feature.loadCustomer();
    assert.match(document.querySelector('.cart-bar').textContent,/1 item no pedido/);
    assert.equal(cart.size,1,'atualização da comanda mantém os itens do cliente');
    dialog.querySelector('form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.equal(dialog.querySelector('[data-order-error]').textContent,'Falha ao enviar');
    assert.equal(orderPosts,1);
  }finally{dom.window.close();}
});
