import {LANDING_ART_STYLE,landingArtStyles,resolveLandingArtStyle} from './art-style.js';

const customerSize=[1312,1199];
const waiterSize=[1024,1536];
const definitions={
  customer:{
    actions:['welcome','qrScan','browsing','callWaiter','enjoy'],
    files:{welcome:'scene-01-welcome-customer-seated-facing-left',qrScan:'scene-02-qr-scan-customer-seated-facing-left',browsing:'scene-03-menu-customer-browsing-facing-left',callWaiter:'scene-04-call-waiter-customer-raised-hand',enjoy:'scene-07-enjoy-customer-eating-sushi'},
    alt:{welcome:['Cliente sentado recebendo a equipe','Cliente sentada recebendo a equipe'],qrScan:['Cliente consultando o QR Code no celular','Cliente consultando o QR Code no celular'],browsing:['Cliente explorando o cardápio no celular','Cliente explorando o cardápio no celular'],callWaiter:['Cliente levantando a mão para pedir atendimento','Cliente levantando a mão para pedir atendimento'],enjoy:['Cliente aproveitando a refeição','Cliente aproveitando a refeição']},
    bounds:{welcome:[{left:.055,top:.011,right:.941,bottom:.983},{left:.053,top:.011,right:.942,bottom:.982}],qrScan:[{left:.053,top:.011,right:.941,bottom:.983},{left:.053,top:.010,right:.942,bottom:.984}],browsing:[{left:.040,top:.015,right:.967,bottom:.991},{left:.037,top:.012,right:.968,bottom:.989}],callWaiter:[{left:.054,top:.008,right:.946,bottom:.991},{left:.053,top:.008,right:.947,bottom:.989}],enjoy:[{left:.053,top:.008,right:.943,bottom:.985},{left:.053,top:.008,right:.948,bottom:.978}]}
  },
  waiter:{
    actions:['welcome','carryingTray'],
    files:{welcome:'scene-01-welcome-waiter-facing-right',carryingTray:'scene-04-call-waiter-carrying-tray'},
    alt:{welcome:['Garçom se aproximando do cliente','Garçonete se aproximando do cliente'],carryingTray:['Garçom passando com bebidas na bandeja','Garçonete passando com bebidas na bandeja']},
    bounds:{welcome:[{left:.153,top:.007,right:.877,bottom:.993},{left:.189,top:.011,right:.883,bottom:.993}],carryingTray:[{left:.065,top:.007,right:.873,bottom:.991},{left:.065,top:.014,right:.886,bottom:.988}]}
  },
  chef:{
    actions:['preparing'],files:{preparing:'scene-05-kitchen-sushi-chef-preparing-temaki'},
    alt:{preparing:['Sushiwoman preparando temaki','Sushiman preparando temaki']},
    bounds:{preparing:[{left:.113,top:.010,right:.936,bottom:.993},{left:.105,top:.014,right:.937,bottom:.994}]}
  }
};

function makeImage(style,role,action,variant,index){
  const definition=definitions[role],suffix=variant==='v02'?'-v02':'';
  const scale=landingArtStyles[style].sceneScale[role]??1;
  return {src:`/images/landing/${style}/${definition.files[action]}${suffix}.webp`,alt:definition.alt[action][index],width:role==='customer'?customerSize[0]:waiterSize[0],height:role==='customer'?customerSize[1]:waiterSize[1],visibleBounds:definition.bounds[action][index],scale,format:'webp',transparent:true};
}

export const landingCastRoles=['customer','waiter','chef'];
export const landingCharacterCatalogues=Object.fromEntries(Object.keys(landingArtStyles).map(style=>[style,Object.fromEntries(Object.entries(definitions).map(([role,definition])=>[role,{actions:definition.actions,variants:{v01:Object.fromEntries(definition.actions.map(action=>[action,makeImage(style,role,action,'v01',0)])),v02:Object.fromEntries(definition.actions.map(action=>[action,makeImage(style,role,action,'v02',1)]))}}]))]));
export const landingCharacterCatalogue=landingCharacterCatalogues[LANDING_ART_STYLE];

export function completeVariants(role,style=LANDING_ART_STYLE){
  const entry=landingCharacterCatalogues[resolveLandingArtStyle(style)]?.[role];
  if(!entry)return [];
  return Object.entries(entry.variants).filter(([,actions])=>entry.actions.every(action=>actions[action]?.src)).map(([variant])=>variant).sort();
}

export function characterAsset(cast,role,action,style=LANDING_ART_STYLE){
  style=resolveLandingArtStyle(style);
  const variant=cast?.[role],entry=landingCharacterCatalogues[style]?.[role];
  if(!variant||!entry?.actions.includes(action))return null;
  const asset=entry.variants[variant]?.[action];
  return asset?{...asset,role,variant,action,style}:null;
}

export function landingCharacterAssetFilesForStyle(style=LANDING_ART_STYLE){
  style=resolveLandingArtStyle(style);
  return Object.entries(landingCharacterCatalogues[style]).flatMap(([role,entry])=>Object.entries(entry.variants).flatMap(([variant,actions])=>Object.entries(actions).map(([action,asset])=>({path:`public${asset.src}`,...asset,role,variant,action}))));
}

export const landingCharacterAssetFiles=landingCharacterAssetFilesForStyle();
export const landingCharacterAssetFilesByStyle=Object.fromEntries(Object.keys(landingArtStyles).map(style=>[style,landingCharacterAssetFilesForStyle(style)]));
