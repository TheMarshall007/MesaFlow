import {landingSceneAssets as art} from './scene-assets.js';
import {renderNarrativeSection} from './narrative-section.js';

const image=(asset,position='')=>({asset,position});
function scenes(qrMode,hasFestival){
  const qrDescription=qrMode==='cards'
    ?'Use o QR Code que a equipe entrega e abra o cardápio da casa no celular.'
    :'Aponte a câmera para o QR Code da mesa e abra o cardápio da casa no celular.';
  return [
    {id:'welcome',number:'01',eyebrow:'CHEGUE E RELAXE',title:'Sinta-se em casa.',description:'A gente recebe você com cuidado para a experiência começar bem.',layout:'editorial',align:'left',images:[image(art.welcomeCustomer,'customer'),image(art.welcomeWaiter,'waiter')]},
    {id:'qr-code',number:'02',eyebrow:'O PRIMEIRO PASSO',title:'Tudo começa com um QR Code.',description:qrDescription,layout:'immersive',images:qrMode==='cards'?[image(art.qrCustomer,'customer')]:[image(art.qrCustomer,'customer'),image(art.qrTableCard,'qr')]},
    {id:'menu-story',number:'03',eyebrow:'SABORES DA CASA',title:'Escolha no seu ritmo.',description:hasFestival?'Explore pratos à la carte e itens do festival, identificados no cardápio. Escolha com calma.':'Explore as categorias, conheça os pratos à la carte e escolha com calma.',layout:'spotlight',interactive:true,images:[image(art.menuCustomer,'customer')]},
    {id:'order-story',number:'04',eyebrow:'QUANDO BATER A VONTADE',title:'Seu pedido, a um toque.',description:'Quando encontrar o que quer, envie seu pedido pelo cardápio. Se precisar de ajuda, a equipe está por perto.',layout:'editorial',align:'right',images:[image(art.raisedHand,'customer'),image(art.waiterTray,'waiter')]},
    {id:'kitchen-story',number:'05',eyebrow:'PREPARADO NA CASA',title:'Feito com cuidado.',description:'Da cozinha à mesa, cada pedido é preparado pela equipe da casa.',layout:'immersive',images:[image(art.chef,'chef')]},
    {id:'delivery-story',number:'06',eyebrow:'SÓ MAIS UM INSTANTE',title:'Do nosso balcão à sua mesa.',description:'A equipe leva até você os sabores que escolheu.',layout:'editorial',align:'left',images:[image(art.waiterTray,'waiter'),image(art.welcomeCustomer,'customer')]},
    {id:'enjoy-story',number:'07',eyebrow:'APROVEITE A CASA',title:'Aproveite cada momento.',description:'Curta a refeição com tranquilidade. Você pode consultar sua comanda e acompanhar os pedidos pelo celular.',layout:'editorial',align:'right',images:[image(art.enjoying,'customer')]}
  ];
}

function renderLayers(images,hero=false){
  return `<figure class="story-art${hero?' story-art--hero':''}" data-story-art aria-label="Ilustração da experiência na casa">${images.map(({asset,position})=>`<img class="story-layer story-layer--${position}" src="${asset.src}" alt="${asset.alt}" width="${asset.width}" height="${asset.height}" ${hero?'fetchpriority="high" decoding="async"':'loading="lazy" decoding="async"'} data-story-layer>`).join('')}</figure>`;
}

export function renderLandingStory({qrMode='table',hasFestival=false}={}){
  const hero={id:'landing-hero',layout:'hero',align:'left',eyebrow:'BEM-VINDO À CASA',title:'Mais sabor. Menos espera.',description:'Uma boa mesa, os sabores que você gosta e tempo para aproveitar.',actions:[{id:'catalogue',label:'Conheça o cardápio',primary:true},{id:'qr',label:'Acessar minha comanda'}]};
  const closing={id:'story-ending',layout:'closing',align:'center',eyebrow:'A MESA ESTÁ PRONTA',title:'Descubra os sabores da casa.',description:'Explore o cardápio e escolha o que combina com seu momento.',actions:[{id:'catalogue',label:'Explorar cardápio',primary:true},{id:'qr',label:'Acessar minha comanda'}]};
  return `<main class="landing-experience" data-landing-story><div class="story-thread" aria-hidden="true"><span></span></div>${renderNarrativeSection({...hero,images:[image(art.welcomeCustomer,'customer'),image(art.welcomeWaiter,'waiter')]},{hero:true})}${scenes(qrMode,hasFestival).map(scene=>renderNarrativeSection(scene)).join('')}${renderNarrativeSection(closing,{closing:true})}<section class="landing-catalogue" id="landing-catalogue"><header class="catalogue-intro" data-story-reveal><p class="eyebrow">UM PRIMEIRO OLHAR</p><h2>Os sabores da casa.</h2><p>Conheça pratos, categorias e valores antes de fazer seu pedido.</p></header><div class="landing-full-menu" data-full-menu></div><p class="catalogue-qr-hint">Para pedir, acesse sua comanda pelo QR Code da mesa ou pelo cartão da equipe.</p></section></main>`;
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
  root.querySelectorAll('[data-story-art]').forEach(figure=>{let pending=figure.querySelectorAll('img').length;const failed=()=>{pending--;if(!pending&&!figure.querySelector('img'))figure.hidden=true;};figure.querySelectorAll('img').forEach(img=>{if(img.complete){if(!img.naturalWidth){img.remove();failed();}else pending--;}else img.addEventListener('error',()=>{img.remove();failed();},{once:true});});});
  if(reducedMotion)return {destroy(){removeEventListener('scroll',updateThread);removeEventListener('resize',updateThread);cancelAnimationFrame(frame);}};
  try{
    const {gsap,ScrollTrigger}=await loadGsap();if(!gsap||!ScrollTrigger)throw new Error('GSAP unavailable');gsap.registerPlugin(ScrollTrigger);
    root.querySelectorAll('[data-story-reveal]').forEach(element=>animations.push(gsap.fromTo(element,{autoAlpha:0,y:18},{autoAlpha:1,y:0,duration:.65,ease:'power2.out',immediateRender:false,scrollTrigger:{trigger:element,start:'top 88%',toggleActions:'play none none reverse'}})));
    root.querySelectorAll('.story-layer').forEach(img=>animations.push(gsap.fromTo(img,{y:8,scale:.99},{y:-8,scale:1,ease:'none',scrollTrigger:{trigger:img.closest('[data-story-section]'),start:'top bottom',end:'bottom top',scrub:.8}})));
  }catch{animations.forEach(animation=>{animation.scrollTrigger?.kill();animation.kill();});root.querySelectorAll('[data-story-reveal]').forEach(element=>{element.style.opacity='';element.style.visibility='';element.style.transform='';});}
  return {destroy(){removeEventListener('scroll',updateThread);removeEventListener('resize',updateThread);cancelAnimationFrame(frame);animations.forEach(animation=>{animation.scrollTrigger?.kill();animation.kill();});}};
}
