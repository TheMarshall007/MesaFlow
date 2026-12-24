import {landingSceneAssets as art} from './scene-assets.js';
import {characterAsset} from './character-assets.js';
import {renderNarrativeSection} from './narrative-section.js';

const layer=(asset,slot,enter)=>asset?{asset,slot,enter}:null;
const layers=(...items)=>items.filter(Boolean);
function scenes({qrMode,hasFestival,cast}){
  const qr=layer(characterAsset(cast,'customer','qrScan'),'customer','right');
  if(qrMode!=='cards')qr.object={asset:art.qrTableCard,slot:'table-qr'};
  return [
    {id:'welcome',number:'01',eyebrow:'BEM-VINDO À CASA',title:'Sinta-se em casa.',description:'A gente recebe você com cuidado para a experiência começar bem.',layout:'editorial',align:'left',layers:layers(layer(characterAsset(cast,'waiter','welcome'),'waiter','left'),layer(characterAsset(cast,'customer','welcome'),'customer','right'))},
    {id:'qr-code',number:'02',eyebrow:'UM COMEÇO SIMPLES',title:'Tudo começa com um QR Code.',description:qrMode==='cards'?'Use o QR Code do cartão entregue pela equipe para abrir o cardápio.':'Aponte a câmera para o QR Code da mesa e abra o cardápio da casa.',layout:'immersive',layers:layers(qr)},
    {id:'service-modes',number:'03',eyebrow:'DO SEU JEITO',title:'Escolha entre à la carte e festival.',description:'As opções disponíveis aparecem no cardápio da casa.',layout:'modes',modes:[{label:'À la carte',description:'Escolha pratos e bebidas individualmente, no seu ritmo.'},...(hasFestival?[{label:'Festival',description:'Aproveite à vontade os itens disponíveis no buffet. Se quiser, solicite itens adicionais pelo aplicativo, conforme as opções da casa.'}]:[])]},
    {id:'menu-story',number:'04',eyebrow:'SABORES DA CASA',title:'Explore o cardápio.',description:'Conheça as categorias, veja ingredientes e valores e abra os detalhes dos pratos. Esta demonstração é apenas para consulta.',layout:'spotlight',interactive:true,layers:layers(layer(characterAsset(cast,'customer','browsing'),'customer','left'))},
    {id:'place-order',number:'05',eyebrow:'QUANDO ENCONTRAR O SEU',title:'Faça seu pedido pelo celular.',description:'Na comanda da mesa, selecione os itens que deseja e envie o pedido à equipe. No festival, pedidos adicionais seguem as opções disponíveis da casa.',layout:'editorial',align:'right',layers:[]},
    {id:'request-service',number:'06',eyebrow:'A EQUIPE ESTÁ POR PERTO',title:'Precisa de ajuda? Chame pelo celular.',description:'Levantar a mão pode passar despercebido em um salão movimentado. Pela comanda, solicite atendimento e acompanhe a confirmação. Toque no exemplo para ver a interface.',layout:'editorial',align:'left',serviceDemo:true,layers:layers(layer(characterAsset(cast,'waiter','carryingTray'),'waiter','left'),layer(characterAsset(cast,'customer','callWaiter'),'customer','right'))},
    {id:'kitchen-story',number:'07',eyebrow:'PREPARADO COM CUIDADO',title:'Feito na cozinha da casa.',description:'Da preparação ao cuidado de cada ingrediente, a cozinha acompanha o seu pedido.',layout:'immersive',layers:layers(layer(characterAsset(cast,'chef','preparing'),'chef','up'))},
    {id:'order-tracking',number:'08',eyebrow:'TUDO NA COMANDA',title:'Acompanhe e consulte pelo celular.',description:'Veja o andamento dos pedidos quando a casa disponibilizar esse acompanhamento e consulte os itens vinculados à sua comanda.',layout:'editorial',align:'right',layers:[]},
    {id:'enjoy-story',number:'09',eyebrow:'APROVEITE A CASA',title:'Aproveite cada momento.',description:'O cardápio e a comanda ficam à mão para você curtir a refeição com tranquilidade.',layout:'immersive',layers:layers(layer(characterAsset(cast,'customer','enjoy'),'customer','up'))}
  ];
}

export function renderLandingStory({qrMode='table',hasFestival=false,cast={customer:'v01',waiter:'v01',chef:'v01'}}={}){
  const hero={id:'landing-hero',layout:'hero',align:'left',eyebrow:'BEM-VINDO À CASA',title:'Mais sabor. Menos espera.',description:'Uma boa mesa, os sabores que você gosta e tempo para aproveitar.',actions:[{id:'catalogue',label:'Conheça o cardápio',primary:true},{id:'qr',label:'Acessar minha comanda'}],layers:layers(layer(characterAsset(cast,'customer','welcome'),'customer','right'))};
  const closing={id:'story-ending',layout:'closing',align:'center',eyebrow:'A MESA ESTÁ PRONTA',title:'Descubra os sabores da casa.',description:'Explore o cardápio público e escolha o que combina com seu momento.',actions:[{id:'catalogue',label:'Explorar cardápio',primary:true},{id:'qr',label:'Acessar minha comanda'}]};
  return `<main class="landing-experience" data-landing-story>${renderNarrativeSection(hero,{hero:true})}${scenes({qrMode,hasFestival,cast}).map(scene=>renderNarrativeSection(scene)).join('')}${renderNarrativeSection(closing,{closing:true})}<section class="landing-catalogue" id="landing-catalogue"><header class="catalogue-intro" data-story-reveal><p class="eyebrow">UM PRIMEIRO OLHAR</p><h2>Os sabores da casa.</h2><p>Conheça pratos, categorias e valores antes de acessar sua comanda.</p></header><div class="landing-full-menu" data-full-menu></div><p class="catalogue-qr-hint">Para pedir, acesse sua comanda pelo QR Code da mesa ou pelo cartão da equipe.</p></section></main>`;
}

async function loadGsap(){
  if(window.gsap&&window.ScrollTrigger)return {gsap:window.gsap,ScrollTrigger:window.ScrollTrigger};
  const base='/vendor/gsap/3.15.1';
  const load=src=>new Promise((resolve,reject)=>{const found=document.querySelector(`script[data-story-gsap="${src}"]`);if(found){if(window.gsap&&window.ScrollTrigger)return resolve();found.addEventListener('load',resolve,{once:true});found.addEventListener('error',reject,{once:true});return;}const script=document.createElement('script');script.src=src;script.async=true;script.dataset.storyGsap=src;script.onload=resolve;script.onerror=reject;document.head.append(script);});
  await load(`${base}/gsap.min.js`);await load(`${base}/ScrollTrigger.min.js`);return {gsap:window.gsap,ScrollTrigger:window.ScrollTrigger};
}

export async function enhanceLandingStory(root,{reducedMotion=false}={}){
  if(!root)return {destroy(){}};
  const sequence=root,thread=root.querySelector('.story-thread');let frame=0,animations=[];
  const updateThread=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(!thread)return;const rect=sequence.getBoundingClientRect(),travel=Math.max(1,sequence.scrollHeight-innerHeight);thread.style.setProperty('--story-progress',String(Math.max(0,Math.min(1,(scrollY+innerHeight-rect.top)/travel))));});};
  addEventListener('scroll',updateThread,{passive:true});addEventListener('resize',updateThread,{passive:true});updateThread();
  root.querySelectorAll('[data-story-art]').forEach(figure=>{figure.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{img.closest('.story-slot,.story-object')?.remove();if(!figure.querySelector('.story-slot'))figure.hidden=true;},{once:true}));});
  if(reducedMotion)return {destroy(){removeEventListener('scroll',updateThread);removeEventListener('resize',updateThread);cancelAnimationFrame(frame);}};
  try{
    const {gsap,ScrollTrigger}=await loadGsap();if(!gsap||!ScrollTrigger)throw new Error('GSAP unavailable');gsap.registerPlugin(ScrollTrigger);
    root.querySelectorAll('[data-story-reveal]').forEach(element=>animations.push(gsap.fromTo(element,{autoAlpha:0,y:18},{autoAlpha:1,y:0,duration:.65,ease:'power2.out',immediateRender:false,scrollTrigger:{trigger:element,start:'top 88%',toggleActions:'play none none none'}})));
    root.querySelectorAll('[data-story-motion]').forEach(element=>{const direction=element.dataset.enter,chef=element.dataset.castRole==='chef',offset=direction==='left'?-26:direction==='right'?26:0;animations.push(gsap.fromTo(element,{x:offset,y:direction==='up'?(chef?4:16):0,autoAlpha:0,scale:chef?.995:.985},{x:0,y:0,autoAlpha:1,scale:1,duration:.75,ease:'power2.out',immediateRender:false,scrollTrigger:{trigger:element.closest('[data-story-section]'),start:'top 82%',toggleActions:'play none none none'}}));});
    root.querySelectorAll('.story-parallax').forEach(element=>{const amplitude=element.closest('[data-cast-role="chef"]')?2:6;animations.push(gsap.fromTo(element,{y:amplitude},{y:-amplitude,ease:'none',scrollTrigger:{trigger:element.closest('[data-story-section]'),start:'top bottom',end:'bottom top',scrub:.8}}));});
  }catch{animations.forEach(animation=>{animation.scrollTrigger?.kill();animation.kill();});root.querySelectorAll('[data-story-reveal],[data-story-motion]').forEach(element=>{element.style.opacity='';element.style.visibility='';element.style.transform='';});}
  return {destroy(){removeEventListener('scroll',updateThread);removeEventListener('resize',updateThread);cancelAnimationFrame(frame);animations.forEach(animation=>{animation.scrollTrigger?.kill();animation.kill();});}};
}
