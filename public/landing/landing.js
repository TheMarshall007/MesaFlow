import {mountLandingDemo,mountReadOnlyMenu} from './smartphone-demo.js';
import {resolveLandingCharacterCast} from './character-cast.js';
import {enhanceLandingStory,renderLandingStory} from './narrative-story.js';

export async function mountLanding({app,slug,api,esc,applyBrandTheme}){
  if(!document.querySelector('link[data-landing-styles]')){const link=document.createElement('link');link.rel='stylesheet';link.href='/landing/landing.css';link.dataset.landingStyles='';document.head.append(link);}
  const data=await api(`/api/public/${encodeURIComponent(slug)}/landing`),restaurant=data.restaurant;applyBrandTheme(restaurant);document.title=`${restaurant.name} · Cardápio e atendimento`;
  const qrMode=data.qrMode==='cards'?'cards':'table',hasFestival=data.products.some(product=>product.kind==='festival'),phoneInstances=[];
  const cast=await resolveLandingCharacterCast({restaurantSlug:slug});
  app.innerHTML=renderLandingStory({qrMode,hasFestival,products:data.products,cast});
  const fullMenu=mountReadOnlyMenu(app.querySelector('[data-full-menu]'),{restaurant,categories:data.categories,products:data.products});
  app.querySelectorAll('[data-phone-mount]').forEach(host=>phoneInstances.push(mountLandingDemo(host,{restaurant,categories:data.categories,products:data.products},host.dataset.demoMode)));
  app.querySelectorAll('[data-story-action]').forEach(button=>button.addEventListener('click',()=>{
    if(button.dataset.storyAction==='catalogue')app.querySelector('#landing-catalogue')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    if(button.dataset.storyAction==='qr')document.dispatchEvent(new CustomEvent('mesaflow:open-qr-scanner',{detail:{qrMode}}));
  }));
  app.querySelectorAll('[data-demo-call]').forEach(button=>button.addEventListener('click',()=>{
    const simulated=button.dataset.simulated!=='true',status=button.closest('[data-service-demo]')?.querySelector('.service-demo-status');
    button.dataset.simulated=String(simulated);button.textContent=simulated?'Solicitação de exemplo':'Solicitar atendimento';
    if(status)status.textContent=simulated?'Exemplo concluído. Nenhum chamado real foi enviado.':'Prévia interativa. Nenhum chamado será enviado.';
  }));
  const motion=await enhanceLandingStory(app.querySelector('[data-landing-story]'),{reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches});
  return {data,qrMode,cast,destroy(){motion.destroy();phoneInstances.forEach(phone=>phone.destroy());fullMenu.destroy();}};
}
