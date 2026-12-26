import {landingSceneAssets as art} from './scene-assets.js';
import {characterAsset} from './character-assets.js';
import {LANDING_ART_STYLE,resolveLandingArtStyle} from './art-style.js';
import {mountServiceDemo} from './service-demo.js';
import {renderNarrativeSection} from './narrative-section.js';

const layer=(asset,slot,enter)=>asset?{asset,slot,enter}:null;
const layers=(...items)=>items.filter(Boolean);
export function getLandingScenes({qrMode,hasFestival,cast,products,artStyle}){
  const aLaCartePhoto=products.find(product=>product.kind!=='festival'&&product.imageUrl);
  const festivalPhoto=products.find(product=>product.kind==='festival'&&product.imageUrl)||aLaCartePhoto;
  const qr=layer(characterAsset(cast,'customer','qrScan',artStyle),'customer','right');
  qr.object={asset:art.qrTableCard,slot:'table-qr'};
  return [
    {id:'welcome',number:'01',eyebrow:'BEM-VINDO À CASA',title:'Sinta-se em casa.',description:'A gente recebe você com cuidado para a experiência começar bem.',layout:'editorial',align:'left',layers:layers(layer(characterAsset(cast,'waiter','welcome',artStyle),'waiter','left'),layer(characterAsset(cast,'customer','welcome',artStyle),'customer','right'))},
    {id:'qr-code',number:'02',eyebrow:'UM COMEÇO SIMPLES',title:'Tudo começa com um QR Code.',description:qrMode==='cards'?'Use o QR Code do cartão entregue pela equipe para abrir o cardápio.':'Aponte a câmera para o QR Code da mesa e abra o cardápio da casa.',layout:'immersive',layers:layers(qr)},
    {id:'service-modes',number:'03',eyebrow:'DO SEU JEITO',title:'Escolha entre à la carte e festival.',description:'Você pode conferir a modalidade registrada no aplicativo ou confirmar com um atendente.',layout:'modes',modes:[{label:'À la carte',description:'Escolha pratos e bebidas individualmente, no seu ritmo.',image:aLaCartePhoto?.imageUrl,imageAlt:aLaCartePhoto?.name},...(hasFestival?[{label:'Festival',description:'Pague um valor fixo por pessoa e aproveite à vontade os itens disponíveis no buffet. Bebidas e itens especiais podem ser pedidos pelo celular, conforme as opções da casa.',image:festivalPhoto?.imageUrl,imageAlt:festivalPhoto?.name}]:[])]},
    {id:'menu-story',number:'04',eyebrow:'SABORES DA CASA',title:'Explore o cardápio.',description:'Conheça as categorias, veja ingredientes e valores e abra os detalhes dos pratos. Esta demonstração é apenas para consulta.',layout:'spotlight',interactive:true,layers:layers(layer(characterAsset(cast,'customer','browsing',artStyle),'customer','left'))},
    {id:'place-order',number:'05',eyebrow:'QUANDO ENCONTRAR O SEU',title:'Faça seu pedido pelo celular.',description:'Escolha uma bebida ou um prato, revise os detalhes e confirme na sua comanda. A prévia abaixo não envia pedidos.',layout:'demo',demo:'order',layers:[]},
    {id:'request-service',number:'06',eyebrow:'A EQUIPE ESTÁ POR PERTO',title:'A equipe está ocupada?',description:'Às vezes, levantar a mão enquanto o atendente passa pode não chamar a atenção. Quando precisar, peça ajuda pelo celular sem sair da mesa.',layout:'editorial',align:'left',serviceDemo:true,serviceScene:true,layers:layers(layer(characterAsset(cast,'customer','callWaiter',artStyle),'customer','right')),passers:[{asset:characterAsset({waiter:'v01'},'waiter','carryingTray',artStyle),slot:'passer-right-to-left',servicePasser:'right-to-left'},{asset:characterAsset({waiter:'v02'},'waiter','carryingTray',artStyle),slot:'passer-left-to-right',servicePasser:'left-to-right'}],waitingLayers:layers(layer(characterAsset(cast,'customer','browsing',artStyle),'customer','right')),arrivalLayers:layers(layer(characterAsset(cast,'waiter','welcome',artStyle),'waiter','left'),layer(characterAsset(cast,'customer','welcome',artStyle),'customer','right'))},
    {id:'kitchen-story',number:'07',eyebrow:'PREPARADO COM CUIDADO',title:'Feito na cozinha da casa.',description:'Da preparação ao cuidado de cada ingrediente, a cozinha acompanha o seu pedido.',layout:'immersive',layers:layers(layer(characterAsset(cast,'chef','preparing',artStyle),'chef','up'))},
    {id:'order-tracking',number:'08',eyebrow:'TUDO NA COMANDA',title:'Acompanhe e consulte pelo celular.',description:'Veja os pedidos, o andamento do preparo e o total estimado da sua comanda. Esta tela ilustrativa usa itens do cardápio e não representa uma conta real.',layout:'demo',demo:'tracking',layers:[]},
    {id:'enjoy-story',number:'09',eyebrow:'APROVEITE A CASA',title:'Aproveite cada momento.',description:'O cardápio e a comanda ficam à mão para você curtir a refeição com tranquilidade.',layout:'immersive',layers:layers(layer(characterAsset(cast,'customer','enjoy',artStyle),'customer','up'))}
  ];
}

export function renderLandingStory({qrMode='table',hasFestival=false,products=[],cast={customer:'v01',waiter:'v01',chef:'v01'},artStyle=LANDING_ART_STYLE}={}){
  artStyle=resolveLandingArtStyle(artStyle);
  const hero={id:'landing-hero',layout:'hero',align:'left',eyebrow:'BEM-VINDO À CASA',title:['Mais sabor.','Menos espera.'],description:'Uma boa mesa, os sabores que você gosta e tempo para aproveitar.',actions:[{id:'catalogue',label:'Conheça o cardápio',primary:true},{id:'qr',label:'Acessar minha comanda'}],layers:layers(layer(characterAsset(cast,'customer','welcome',artStyle),'customer','right'))};
  const closing={id:'story-ending',layout:'closing',align:'center',eyebrow:'A MESA ESTÁ PRONTA',title:'Agora é só aproveitar.',description:'Escolha seus favoritos, saboreie cada momento e conte com a equipe sempre que precisar.',actions:[{id:'catalogue',label:'Ver cardápio da casa',primary:true},{id:'qr',label:'Acessar minha comanda'}]};
  return `<main class="landing-experience" data-landing-story data-art-style="${artStyle}">${renderNarrativeSection(hero,{hero:true})}${getLandingScenes({qrMode,hasFestival,cast,products,artStyle}).map(scene=>renderNarrativeSection(scene)).join('')}${renderNarrativeSection(closing,{closing:true})}<section class="landing-catalogue" id="landing-catalogue"><header class="catalogue-intro" data-story-reveal><p class="eyebrow">UM PRIMEIRO OLHAR</p><h2>Os sabores da casa.</h2><p>Conheça pratos, categorias e valores antes de acessar sua comanda.</p></header><div class="landing-full-menu" data-full-menu></div><p class="catalogue-qr-hint">Para pedir, acesse sua comanda pelo QR Code da mesa ou pelo cartão da equipe.</p></section></main>`;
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
  let serviceDemo=null;
  const updateThread=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{if(!thread)return;const rect=sequence.getBoundingClientRect(),travel=Math.max(1,sequence.scrollHeight-innerHeight);thread.style.setProperty('--story-progress',String(Math.max(0,Math.min(1,(scrollY+innerHeight-rect.top)/travel))));});};
  addEventListener('scroll',updateThread,{passive:true});addEventListener('resize',updateThread,{passive:true});updateThread();
  root.querySelectorAll('[data-story-art]').forEach(figure=>{figure.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{img.closest('.story-slot,.story-object')?.remove();if(!figure.querySelector('.story-slot'))figure.hidden=true;},{once:true}));});
  if(reducedMotion){serviceDemo=mountServiceDemo(root,{reducedMotion:true});return {destroy(){serviceDemo.destroy();removeEventListener('scroll',updateThread);removeEventListener('resize',updateThread);cancelAnimationFrame(frame);}};}
  try{
    const {gsap,ScrollTrigger}=await loadGsap();if(!gsap||!ScrollTrigger)throw new Error('GSAP unavailable');gsap.registerPlugin(ScrollTrigger);
    root.querySelectorAll('[data-story-reveal]').forEach(element=>animations.push(gsap.fromTo(element,{autoAlpha:0,y:18},{autoAlpha:1,y:0,duration:.65,ease:'power2.out',immediateRender:false,scrollTrigger:{trigger:element,start:'top 88%',toggleActions:'play none none none'}})));
    root.querySelectorAll('[data-story-motion]').forEach(element=>{const direction=element.dataset.enter,chef=element.dataset.castRole==='chef',offset=direction==='left'?-26:direction==='right'?26:0;animations.push(gsap.fromTo(element,{x:offset,y:direction==='up'?(chef?4:16):0,autoAlpha:0,scale:chef?.995:.985},{x:0,y:0,autoAlpha:1,scale:1,duration:.75,ease:'power2.out',immediateRender:false,scrollTrigger:{trigger:element.closest('[data-story-section]'),start:'top 82%',toggleActions:'play none none none'}}));});
    root.querySelectorAll('.story-parallax:not([data-static-scene])').forEach(element=>{const amplitude=element.closest('[data-cast-role="chef"]')?2:6;animations.push(gsap.fromTo(element,{y:amplitude},{y:-amplitude,ease:'none',scrollTrigger:{trigger:element.closest('[data-story-section]'),start:'top bottom',end:'bottom top',scrub:.8}}));});
    serviceDemo=mountServiceDemo(root,{gsap,reducedMotion:false});
  }catch{animations.forEach(animation=>{animation.scrollTrigger?.kill();animation.kill();});root.querySelectorAll('[data-story-reveal],[data-story-motion]').forEach(element=>{element.style.opacity='';element.style.visibility='';element.style.transform='';});serviceDemo=mountServiceDemo(root,{reducedMotion:false});}
  return {destroy(){serviceDemo?.destroy();removeEventListener('scroll',updateThread);removeEventListener('resize',updateThread);cancelAnimationFrame(frame);animations.forEach(animation=>{animation.scrollTrigger?.kill();animation.kill();});}};
}
