const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function renderLayer(layer,{hero=false,baseline=layer.asset.visibleBounds?.bottom??1,visibleHeight=1,animate=true}={}){
  const asset=layer.asset;
  const shift=Math.max(0,(baseline-(asset.visibleBounds?.bottom??baseline))*visibleHeight*100);
  const scale=Number.isFinite(Number(asset.scale))?Number(asset.scale):1;
  const motion=animate?`data-story-motion data-enter="${esc(layer.enter||'up')}"`:'data-static-scene';
  const passer=layer.servicePasser?`data-service-passer="${esc(layer.servicePasser)}"`:'';
  return `<div class="story-slot story-slot--${esc(layer.slot)}" style="--baseline-shift:-${shift.toFixed(2)}%" data-story-slot><div class="story-motion" ${motion} ${passer} data-cast-role="${esc(asset.role||'shared')}" data-cast-variant="${esc(asset.variant||'shared')}" data-cast-action="${esc(asset.action||layer.object?.slot||'')}" style="--character-scale:${scale}"><div class="story-scale"><div class="story-parallax" ${animate?'':'data-static-scene'}><img src="${esc(asset.src)}" alt="${esc(asset.alt)}" width="${asset.width}" height="${asset.height}" ${hero?'fetchpriority="high"':'loading="lazy"'} decoding="async" data-story-layer></div></div>${layer.object?`<div class="story-object story-object--${esc(layer.object.slot)}"><img src="${esc(layer.object.asset.src)}" alt="${esc(layer.object.asset.alt)}" width="${layer.object.asset.width}" height="${layer.object.asset.height}" loading="lazy" decoding="async"></div>`:''}</div></div>`;
}

function artwork(scene,hero=false,{animate=true}={}){
  if(!scene.layers?.length&&!(scene.id==='service-passers'&&scene.passers?.length))return '';
  const baseline=Math.max(...[...scene.layers,...(scene.id==='service-passers'?scene.passers||[]:[])].map(layer=>layer.asset.visibleBounds?.bottom??1));
  const sceneName=scene.id==='request-service'?'problem':scene.id.startsWith('service-')?scene.id.replace('service-',''):'';
  const serviceScene=sceneName?`data-service-scene="${esc(sceneName)}"`:'';
  return `<figure class="story-art story-art--${esc(scene.id)}" data-story-art ${serviceScene} aria-label="Ilustração da cena">${scene.layers.map(layer=>renderLayer(layer,{hero,baseline,animate,visibleHeight:layer.slot==='customer'&&['welcome','landing-hero','request-service'].includes(scene.id) ? 0.77 : 1})).join('')}${scene.id==='service-passers'?(scene.passers||[]).map(layer=>renderLayer(layer,{hero,baseline,animate:false,visibleHeight:1})).join(''):''}</figure>`;
}

function serviceDemo(){return `<div class="service-demo" data-service-demo><div class="service-steps"><p><strong>1 · O problema</strong><span>Você tenta chamar enquanto o atendente está ocupado.</span></p><p><strong>2 · Pelo celular</strong><span>Peça atendimento sem precisar levantar a mão.</span></p></div><p class="service-demo-kicker">PRÉVIA DO APLICATIVO</p><button class="call-button service-demo-button" type="button" data-demo-call aria-describedby="service-demo-note">Solicitar atendimento</button><p class="service-demo-status" id="service-demo-note" aria-live="polite">Demonstração automática · nenhum chamado será enviado.</p><div class="service-demo-progress" data-demo-progress role="progressbar" aria-label="Progresso da demonstração" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span data-demo-progress-fill></span></div></div>`;}

function serviceVisual(scene){
  return `<div class="story-service-visual" data-service-visual data-service-phase="problem" data-story-reveal>${artwork(scene,false,{animate:false})}${artwork({...scene,id:'service-passers',layers:[],passers:scene.passers},false,{animate:false})}${artwork({...scene,id:'service-waiting',layers:scene.waitingLayers},false,{animate:false})}${artwork({...scene,id:'service-arrival',layers:scene.arrivalLayers},false,{animate:false})}</div>`;
}

function serviceModes(modes=[]){
  if(!modes.length)return '';
  return `<div class="story-modes" data-story-reveal>${modes.map(mode=>`<article class="story-mode">${mode.image?`<img class="story-mode-photo" src="${esc(mode.image)}" alt="${esc(mode.imageAlt||mode.label)}" loading="lazy" decoding="async">`:''}<p class="story-mode-label">${esc(mode.label)}</p><p>${esc(mode.description)}</p></article>`).join('')}</div>`;
}

export function renderNarrativeSection(scene,{hero=false,closing=false}={}){
  const classes=['story-section',`story-section--${hero?'hero':closing?'closing':scene.layout}`,`story-section--${scene.align||'center'}`];
  const layers=artwork(scene,hero);
  const phone=scene.interactive||scene.demo?`<div class="story-phone-wrap" data-story-reveal><div class="story-phone-halo" aria-hidden="true"></div><div class="story-phone-mount" data-phone-mount data-demo-mode="${esc(scene.demo||'menu')}"></div></div>`:'';
  const media=scene.serviceScene?serviceVisual(scene):scene.interactive?`<div class="story-showcase" data-story-reveal>${layers}${phone}</div>`:scene.demo?`<div class="story-demo-showcase" data-story-reveal>${phone}</div>`:layers;
  const modes=scene.modes?serviceModes(scene.modes):'';
  const actions=scene.actions||[];
  const title=Array.isArray(scene.title)?scene.title.map(line=>`<span>${esc(line)}</span>`).join(''):esc(scene.title);
  return `<section class="${classes.join(' ')}" id="${esc(scene.id)}" data-story-section><div class="story-section-inner"><div class="story-copy" data-story-reveal>${scene.number?`<p class="story-number">${esc(scene.number)}</p>`:''}<p class="eyebrow">${esc(scene.eyebrow||'NA CASA')}</p><h2>${title}</h2><p class="story-description">${esc(scene.description)}</p>${scene.serviceDemo?serviceDemo():''}${actions.length?`<div class="story-actions">${actions.map(action=>`<button class="button ${action.primary?'primary':'ghost'}" type="button" data-story-action="${esc(action.id)}">${esc(action.label)}</button>`).join('')}</div>`:''}</div>${modes}${media}</div></section>`;
}
