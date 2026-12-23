import {landingSceneAssets,qrSceneAsset} from './scene-assets.js';
import {renderNarrativeSection} from './narrative-section.js';

const sceneCopy=(qrMode)=>[
  {id:'welcome',sceneKey:'welcome',number:'01',eyebrow:'CHEGUE E RELAXE',title:'Sinta-se em casa.',description:'A gente cuida dos detalhes para você aproveitar a mesa com calma.',layout:'editorial',align:'left',image:landingSceneAssets.welcome},
  {id:'qr-code',sceneKey:qrMode==='cards'?'qr-card':'qr-table',number:'02',eyebrow:'A PORTA DE ENTRADA',title:'Tudo começa com um QR Code.',description:qrMode==='cards'?'Use o cartão que a equipe entrega e o cardápio abre para você.':'Aponte a câmera para o QR Code da mesa e descubra o cardápio.',layout:'immersive',image:qrSceneAsset(qrMode)},
  {id:'menu-story',sceneKey:'menu',number:'03',eyebrow:'ESCOLHA COM CALMA',title:'Escolha no seu ritmo.',description:'Explore os pratos e encontre o que combina com o seu momento.',layout:'spotlight',interactive:true,image:landingSceneAssets.menu},
  {id:'order-story',sceneKey:'order',number:'04',eyebrow:'QUANDO ENCONTRAR O SEU',title:'Seu pedido, a um toque.',description:'Escolha pelo cardápio e confirme quando estiver pronto. A equipe cuida do próximo passo.',layout:'editorial',align:'right',image:landingSceneAssets.order},
  {id:'kitchen-story',sceneKey:'kitchen',number:'05',eyebrow:'PREPARADO NA CASA',title:'Feito com cuidado.',description:'Cada peça recebe atenção, do primeiro corte ao último detalhe.',layout:'immersive',image:landingSceneAssets.kitchen},
  {id:'delivery-story',sceneKey:'delivery',number:'06',eyebrow:'SÓ MAIS UM INSTANTE',title:'Do nosso balcão à sua mesa.',description:'O cuidado da cozinha chega até você, prato por prato.',layout:'editorial',align:'left',image:landingSceneAssets.delivery},
  {id:'enjoy-story',sceneKey:'enjoy',number:'07',eyebrow:'APROVEITE A NOITE',title:'Aproveite cada momento.',description:'Consulte sua comanda, peça mais ou chame a equipe quando precisar.',layout:'editorial',align:'right',image:landingSceneAssets.enjoy}
];

function heroMarkup(options){return renderNarrativeSection({id:'landing-hero',sceneKey:'hero',layout:'immersive',align:'center',eyebrow:'BEM-VINDO À CASA',title:'Mais sabor. Menos espera.',description:'Uma boa mesa, os sabores que você gosta e tempo para aproveitar.',image:landingSceneAssets.hero,actions:[{id:'catalogue',label:'Descubra o cardápio',primary:true},{id:'qr',label:'Acessar minha comanda'}]},{hero:true,development:options.development});}
function endingMarkup(){return renderNarrativeSection({id:'story-ending',sceneKey:'ending',layout:'spotlight',align:'center',closing:true,eyebrow:'A MESA ESTÁ PRONTA',title:'Descubra os sabores da casa.',description:'Escolha seus favoritos e aproveite a experiência.',actions:[{id:'catalogue',label:'Explorar cardápio',primary:true},{id:'qr',label:'Acessar minha comanda'}]});}

export function renderLandingStory({qrMode='table',development=false}={}){
  const scenes=sceneCopy(qrMode);
  return `<main class="landing-experience${development?' landing-experience--development':''}" data-landing-story><div class="story-sequence"><div class="story-thread" aria-hidden="true"><span></span></div>${heroMarkup({development})}${scenes.map(scene=>renderNarrativeSection(scene,{development})).join('')}${endingMarkup()}</div><section class="landing-catalogue" id="landing-catalogue"><header class="catalogue-intro" data-story-reveal><p class="eyebrow">UM PRIMEIRO OLHAR</p><h2>Os sabores da casa.</h2><p>Conheça o cardápio e explore suas opções com calma.</p></header><div class="landing-full-menu" data-full-menu></div><p class="catalogue-qr-hint">Para pedir, escaneie o QR da mesa ou use o cartão entregue pela equipe.</p></section></main>`;
}

async function loadGsap(){
  if(window.gsap&&window.ScrollTrigger)return {gsap:window.gsap,ScrollTrigger:window.ScrollTrigger};
  const base='/vendor/gsap/3.15.1';
  const load=src=>new Promise((resolve,reject)=>{const found=document.querySelector(`script[data-story-gsap="${src}"]`);if(found){if(window.gsap&&window.ScrollTrigger)return resolve();found.addEventListener('load',resolve,{once:true});found.addEventListener('error',reject,{once:true});return;}const script=document.createElement('script');script.src=src;script.async=true;script.dataset.storyGsap=src;script.onload=resolve;script.onerror=reject;document.head.append(script);});
  await load(`${base}/gsap.min.js`);await load(`${base}/ScrollTrigger.min.js`);return {gsap:window.gsap,ScrollTrigger:window.ScrollTrigger};
}

export async function enhanceLandingStory(root,{reducedMotion=false}={}){
  const sequence=root.querySelector('.story-sequence');let frame=0,animations=[],triggerRefresh=null;
  const updateThread=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{const top=scrollY+sequence.getBoundingClientRect().top,travel=Math.max(1,sequence.offsetHeight-innerHeight),progress=Math.max(0,Math.min(1,(scrollY-top)/travel));sequence.style.setProperty('--story-progress',String(progress));});};
  addEventListener('scroll',updateThread,{passive:true});addEventListener('resize',updateThread,{passive:true});updateThread();
  const development=root.classList.contains('landing-experience--development');
  root.querySelectorAll('[data-story-art] img').forEach(image=>{image.addEventListener('load',()=>{const art=image.closest('[data-story-art]');if(art)art.dataset.asset='ready';},{once:true});image.addEventListener('error',()=>{const art=image.closest('[data-story-art]');if(!art)return;art.dataset.asset='missing';image.remove();if(!development){art.hidden=true;art.closest('[data-story-section]')?.classList.add('story-no-art');}}, {once:true});});
  if(reducedMotion)return {destroy(){removeEventListener('scroll',updateThread);removeEventListener('resize',updateThread);cancelAnimationFrame(frame);}};
  try{
    const {gsap,ScrollTrigger}=await loadGsap();if(!gsap||!ScrollTrigger)throw new Error('GSAP unavailable');gsap.registerPlugin(ScrollTrigger);
    root.querySelectorAll('[data-story-reveal]').forEach(element=>{const anim=gsap.fromTo(element,{autoAlpha:0,y:24},{autoAlpha:1,y:0,duration:.75,ease:'power2.out',immediateRender:false,scrollTrigger:{trigger:element,start:'top 88%',toggleActions:'play none none reverse'}});animations.push(anim);});
    root.querySelectorAll('.story-art img').forEach(image=>{const anim=gsap.fromTo(image,{yPercent:2,scale:.99},{yPercent:-2,scale:1,ease:'none',scrollTrigger:{trigger:image.closest('[data-story-section]'),start:'top bottom',end:'bottom top',scrub:.7}});animations.push(anim);});
    triggerRefresh=()=>ScrollTrigger.refresh();addEventListener('load',triggerRefresh,{once:true});return {destroy(){removeEventListener('scroll',updateThread);removeEventListener('resize',updateThread);removeEventListener('load',triggerRefresh);cancelAnimationFrame(frame);animations.forEach(animation=>{animation.scrollTrigger?.kill();animation.kill();});}};
  }catch{
    animations.forEach(animation=>{animation.scrollTrigger?.kill();animation.kill();});
    root.querySelectorAll('[data-story-reveal]').forEach(element=>{element.style.opacity='';element.style.visibility='';element.style.transform='';});
    return {destroy(){removeEventListener('scroll',updateThread);removeEventListener('resize',updateThread);cancelAnimationFrame(frame);}};
  }
}
