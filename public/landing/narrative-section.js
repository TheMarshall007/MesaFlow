const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function renderArtwork(scene,{development=false,hero=false}={}){
  if(!scene.image)return '';
  const {image}=scene,ratio=Number(image.aspectRatio)||1.25;
  return `<figure class="story-art${hero?' story-art--hero':''}" data-story-art data-asset="pending" style="--art-ratio:${ratio}"><img src="${esc(image.src)}" alt="${esc(image.alt)}" width="${image.width}" height="${image.height}" ${hero?'fetchpriority="high" decoding="async"':'loading="lazy" decoding="async"'}>${development?'<figcaption class="story-art-placeholder">ILUSTRAÇÃO EXTERNA · ARQUIVO AINDA NÃO DISPONÍVEL</figcaption>':''}</figure>`;
}

export function renderNarrativeSection(scene,options={}){
  const classes=['story-section',`story-section--${scene.layout}`,`story-section--${scene.align||'center'}`,...(scene.closing?['story-section--closing']:[]),...(options.hero?['story-section--hero']:[])];
  const media=scene.interactive?`<div class="story-phone-wrap" data-story-reveal><div class="story-phone-halo" aria-hidden="true"></div><div class="story-phone-mount" data-phone-mount></div></div>${renderArtwork(scene,options)}`:renderArtwork(scene,options);
  const actions=scene.actions|| (scene.action?[scene.action]:[]);
  return `<section class="${classes.join(' ')}" id="${esc(scene.id)}" data-story-section data-scene="${esc(scene.sceneKey||scene.id)}"><div class="story-section-inner"><div class="story-copy" data-story-reveal>${scene.number?`<p class="story-number">${esc(scene.number)}</p>`:''}<p class="eyebrow">${esc(scene.eyebrow||'NA CASA')}</p><h2>${esc(scene.title)}</h2><p class="story-description">${esc(scene.description)}</p>${actions.length?`<div class="story-actions">${actions.map(action=>`<button class="button ${action.primary?'primary':'ghost'}" type="button" data-story-action="${esc(action.id)}">${esc(action.label)}</button>`).join('')}</div>`:''}</div>${media}</div></section>`;
}
