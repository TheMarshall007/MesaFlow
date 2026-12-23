import {mountReadOnlyMenu,mountSmartphoneDemo} from './smartphone-demo.js';
import {enhanceLandingStory,renderLandingStory} from './narrative-story.js';

export async function mountLanding({app,slug,api,esc,applyBrandTheme}){
  if(!document.querySelector('link[data-landing-styles]')){const link=document.createElement('link');link.rel='stylesheet';link.href='/landing/landing.css';link.dataset.landingStyles='';document.head.append(link);}
  const data=await api(`/api/public/${encodeURIComponent(slug)}/landing`),restaurant=data.restaurant;applyBrandTheme(restaurant);document.title=`${restaurant.name} · Cardápio e atendimento`;
  const qrMode=data.qrMode==='cards'?'cards':'table',development=new URLSearchParams(location.search).get('landingDebug')==='1',phoneInstances=[];
  app.innerHTML=renderLandingStory({qrMode,development});
  const fullMenu=mountReadOnlyMenu(app.querySelector('[data-full-menu]'),{restaurant,categories:data.categories,products:data.products});
  app.querySelectorAll('[data-phone-mount]').forEach(host=>phoneInstances.push(mountSmartphoneDemo(host,{restaurant,categories:data.categories,products:data.products})));
  app.querySelectorAll('[data-story-action]').forEach(button=>button.addEventListener('click',()=>{
    if(button.dataset.storyAction==='catalogue')app.querySelector('#landing-catalogue')?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
    if(button.dataset.storyAction==='qr')document.dispatchEvent(new CustomEvent('mesaflow:open-qr-scanner',{detail:{qrMode}}));
  }));
  const motion=await enhanceLandingStory(app.querySelector('[data-landing-story]'),{reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches});
  return {data,qrMode,destroy(){motion.destroy();phoneInstances.forEach(phone=>phone.destroy());fullMenu.destroy();}};
}
