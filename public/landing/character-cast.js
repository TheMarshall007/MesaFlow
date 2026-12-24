import {completeVariants,landingCharacterCatalogue,landingCastRoles} from './character-assets.js';

const storagePrefix='mesaflow:landing-cast:v1:';
const imageCache=new Map();

export function characterCastKey(cast,roles=landingCastRoles){
  return roles.map(role=>`${role}.${cast?.[role]||'none'}`).join('|');
}

export function characterCastCombinations(roles=landingCastRoles){
  return roles.reduce((combinations,role)=>{
    const variants=completeVariants(role);
    return combinations.flatMap(current=>variants.map(variant=>({...current,[role]:variant})));
  },[{}]);
}

export function chooseCharacterCast({previousKey='',random=Math.random,roles=landingCastRoles}={}){
  const combinations=characterCastCombinations(roles);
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

async function variantReady(role,variant,loadAsset){
  const actions=landingCharacterCatalogue[role]?.variants[variant];
  if(!actions||!completeVariants(role).includes(variant))return false;
  const results=await Promise.allSettled(Object.values(actions).map(asset=>loadAsset(asset.src)));
  return results.every(result=>result.status==='fulfilled');
}

export async function resolveLandingCharacterCast({restaurantSlug,storage,random=Math.random,loadAsset=preloadImage}={}){
  if(!storage){try{storage=globalThis.sessionStorage;}catch{storage=null;}}
  const storageKey=`${storagePrefix}${restaurantSlug||'restaurant'}`;
  let previousKey='';
  try{previousKey=storage?.getItem(storageKey)||'';}catch{}
  const cast=chooseCharacterCast({previousKey,random});
  for(const role of landingCastRoles){
    if(await variantReady(role,cast[role],loadAsset))continue;
    const fallback=completeVariants(role).filter(variant=>variant!==cast[role]);
    let resolved=null;
    for(const variant of fallback){if(await variantReady(role,variant,loadAsset)){resolved=variant;break;}}
    cast[role]=resolved;
  }
  const finalKey=characterCastKey(cast);
  try{storage?.setItem(storageKey,finalKey);}catch{}
  return cast;
}

export function clearCharacterPreloadCache(){imageCache.clear();}
