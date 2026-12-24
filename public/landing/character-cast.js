import {completeVariants,landingCharacterCatalogues,landingCastRoles} from './character-assets.js';
import {LANDING_ART_STYLE,resolveLandingArtStyle} from './art-style.js';

const storagePrefix='mesaflow:landing-cast:v1:';
const imageCache=new Map();

export function characterCastKey(cast,roles=landingCastRoles){
  return roles.map(role=>`${role}.${cast?.[role]||'none'}`).join('|');
}

export function characterCastCombinations(roles=landingCastRoles,style=LANDING_ART_STYLE){
  return roles.reduce((combinations,role)=>{
    const variants=completeVariants(role,style);
    return combinations.flatMap(current=>variants.map(variant=>({...current,[role]:variant})));
  },[{}]);
}

export function chooseCharacterCast({previousKey='',random=Math.random,roles=landingCastRoles,style=LANDING_ART_STYLE}={}){
  const combinations=characterCastCombinations(roles,style);
  const eligible=combinations.filter(cast=>characterCastKey(cast,roles)!==previousKey);
  const candidates=eligible.length?eligible:combinations;
  const value=Number(random());
  const index=Math.min(candidates.length-1,Math.max(0,Math.floor((Number.isFinite(value)?value:0)*candidates.length)));
  return {...candidates[index]};
}

function preloadImage(src){
  if(imageCache.has(src))return imageCache.get(src);
  const task=new Promise((resolve,reject)=>{
    if(typeof Image==='undefined'){resolve();return;}
    const image=new Image();image.decoding='async';
    image.onload=()=>{const decoded=typeof image.decode==='function'?image.decode().catch(()=>{}):Promise.resolve();decoded.then(()=>resolve());};
    image.onerror=()=>reject(new Error(`Asset indisponível: ${src}`));
    image.src=src;
    if(image.complete){if(image.naturalWidth>0)image.onload();else if(image.naturalWidth===0)image.onerror();}
  });
  imageCache.set(src,task);
  task.catch(()=>imageCache.delete(src));
  return task;
}

async function variantReady(role,variant,loadAsset,style){
  const actions=landingCharacterCatalogues[style]?.[role]?.variants[variant];
  if(!actions||!completeVariants(role,style).includes(variant))return false;
  const results=await Promise.allSettled(Object.values(actions).map(asset=>loadAsset(asset.src)));
  return results.every(result=>result.status==='fulfilled');
}

export async function resolveLandingCharacterCast({restaurantSlug,storage,random=Math.random,loadAsset=preloadImage,style=LANDING_ART_STYLE}={}){
  style=resolveLandingArtStyle(style);
  if(!storage){try{storage=globalThis.sessionStorage;}catch{storage=null;}}
  const storageKey=`${storagePrefix}${restaurantSlug||'restaurant'}`;
  let previousKey='';
  try{previousKey=storage?.getItem(storageKey)||'';}catch{}
  const cast=chooseCharacterCast({previousKey,random,style});
  for(const role of landingCastRoles){
    if(await variantReady(role,cast[role],loadAsset,style))continue;
    const fallback=completeVariants(role,style).filter(variant=>variant!==cast[role]);
    let resolved=null;
    for(const variant of fallback){if(await variantReady(role,variant,loadAsset,style)){resolved=variant;break;}}
    cast[role]=resolved;
  }
  const finalKey=characterCastKey(cast);
  try{storage?.setItem(storageKey,finalKey);}catch{}
  return cast;
}

export function clearCharacterPreloadCache(){imageCache.clear();}
