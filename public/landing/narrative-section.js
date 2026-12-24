const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function artwork(scene,hero=false){
  if(!scene.images?.length)return '';
  return `<figure class="story-art" data-story-art aria-label="Ilustração da cena">${scene.images.map(({asset,position})=>`<img class="story-layer story-layer--${esc(position)}" src="${esc(asset.src)}" alt="${esc(asset.alt)}" width="${asset.width}" height="${asset.height}" ${hero?'fetchpriority="high"':'loading="lazy"'} decoding="async" data-story-layer>`).join('')}</figure>`;
}

export function renderNarrativeSection(scene,{hero=false,closing=false}={}){
  const classes=['story-section',`story-section--${hero?'hero':closing?'closing':scene.layout}`,`story-section--${scene.align||'center'}`];
  const layers=artwork(scene,hero);
  const phone=scene.interactive?`<div class="story-phone-wrap" data-story-reveal><div class="story-phone-halo" aria-hidden="true"></div><div class="story-phone-mount" data-phone-mount></div></div>`:'';
  const media=scene.interactive?`<div class="story-showcase" data-story-reveal>${layers}${phone}</div>`:layers;
  const actions=scene.actions||[];
  return `<section class="${classes.join(' ')}" id="${esc(scene.id)}" data-story-section><div class="story-section-inner"><div class="story-copy" data-story-reveal>${scene.number?`<p class="story-number">${esc(scene.number)}</p>`:''}<p class="eyebrow">${esc(scene.eyebrow||'NA CASA')}</p><h2>${esc(scene.title)}</h2><p class="story-description">${esc(scene.description)}</p>${actions.length?`<div class="story-actions">${actions.map(action=>`<button class="button ${action.primary?'primary':'ghost'}" type="button" data-story-action="${esc(action.id)}">${esc(action.label)}</button>`).join('')}</div>`:''}</div>${media}</div></section>`;
}
