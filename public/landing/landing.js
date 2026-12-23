import {landingAssetManifest} from './asset-manifest.js';
import {mountReadOnlyMenu,mountSmartphoneDemo} from './smartphone-demo.js';
import {mountStory} from './story-controller.js';

export async function mountLanding({app,slug,api,esc,applyBrandTheme}){
  if(!document.querySelector('link[data-landing-styles]')){const link=document.createElement('link');link.rel='stylesheet';link.href='/landing/landing.css';link.dataset.landingStyles='';document.head.append(link);}
  const data=await api(`/api/public/${encodeURIComponent(slug)}/landing`),restaurant=data.restaurant;applyBrandTheme(restaurant);document.title=`${restaurant.name} · Cardápio e atendimento`;
  const qrMode=data.qrMode==='cards'?'cards':'table',desktop=matchMedia('(min-width: 761px)').matches,variant=landingAssetManifest.variants[qrMode][desktop?'desktop':'mobile'];
  const debug=new URLSearchParams(location.search).get('landingDebug')==='1',escape=esc||((value)=>String(value??''));
  app.innerHTML=`<main class="landing-page landing-poc"><section class="landing-hero"><div class="landing-hero-content"><p class="eyebrow">BEM-VINDO À CASA</p><h1>Uma boa experiência começa à mesa.</h1><p>${escape(restaurant.name)} conecta cardápio e atendimento pelo QR. ${qrMode==='cards'?'Receba seu cartão da equipe.':'Encontre o QR fixo na sua mesa.'}</p><div class="landing-actions"><button class="button primary" type="button" data-landing-menu>Explorar cardápio</button><button class="button ghost" type="button" data-landing-scan>Acessar minha comanda</button></div><small>Explore esta apresentação sem abrir uma comanda nem enviar pedidos.</small></div><a class="landing-skip" href="#landing-information">Pular apresentação ↓</a></section>
  <section class="cinematic-section" id="landing-story"><div class="cinematic-copy"><p class="eyebrow">ASSIM FUNCIONA NA CASA</p><h2>Da mesa ao cardápio, em um instante.</h2><p>${qrMode==='cards'?'A equipe entrega um cartão vinculado à mesa.':'O QR fixo na mesa leva você ao lugar certo.'} Aponte a câmera e conheça o menu.</p></div><div class="cinematic-mount" data-cinematic-mount></div><p class="cinematic-caption">A demonstração é independente: nenhum pedido ou comanda será criado.</p></section>
  <section class="landing-information" id="landing-information"><div class="landing-menu-intro"><p class="eyebrow">CARDÁPIO PARA CONHECER</p><h2>Explore os sabores da casa.</h2><p>Veja categorias e pratos reais. Esta demonstração permite somente a consulta; os pedidos são feitos após escanear o QR da mesa ou do cartão.</p></div><div class="landing-full-menu" data-full-menu></div><button class="button primary" type="button" data-landing-scan>Escanear QR da mesa</button></section><footer class="landing-footer">${escape(restaurant.name)} · Cardápio e atendimento por QR</footer>${debug?'<p class="landing-poc-badge">MODO DE TESTE · ?landingDebug=1</p>':''}</main>`;
  const story=await mountStory(app.querySelector('[data-cinematic-mount]'),{asset:variant,debug,reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches});
  const phoneHost=app.querySelector('[data-smartphone-host]'),phone=mountSmartphoneDemo(phoneHost,{restaurant,categories:data.categories,products:data.products});
  const screenMenu=mountReadOnlyMenu(app.querySelector('[data-readonly-screen-host]'),{restaurant,categories:data.categories,products:data.products});
  const menu=mountReadOnlyMenu(app.querySelector('[data-full-menu]'),{restaurant,categories:data.categories,products:data.products});
  app.querySelector('[data-landing-menu]').onclick=()=>app.querySelector('#landing-information').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  app.querySelectorAll('[data-landing-scan]').forEach(button=>button.onclick=()=>document.dispatchEvent(new CustomEvent('mesaflow:open-qr-scanner',{detail:{qrMode}})));
  return {data,story,destroy(){phone.destroy();screenMenu.destroy();menu.destroy();story.destroy();}};
}
