const image=(filename,alt,width,height,visibleBounds,scale=1)=>({
  src:`/images/landing/${filename}`,
  alt,
  width,
  height,
  visibleBounds,
  scale,
  format:'webp',
  transparent:true
});

const customerSize=[1312,1199];
const waiterSize=[1024,1536];

export const landingCharacterCatalogue={
  customer:{
    actions:['welcome','qrScan','browsing','callWaiter','enjoy'],
    variants:{
      v01:{
        welcome:image('scene-01-welcome-customer-seated-facing-left.webp','Cliente sentado recebendo a equipe',...customerSize,{left:.055,top:.011,right:.941,bottom:.983}),
        qrScan:image('scene-02-qr-scan-customer-seated-facing-left.webp','Cliente consultando o QR Code no celular',...customerSize,{left:.053,top:.011,right:.941,bottom:.983}),
        browsing:image('scene-03-menu-customer-browsing-facing-left.webp','Cliente explorando o cardápio no celular',...customerSize,{left:.040,top:.015,right:.967,bottom:.991}),
        callWaiter:image('scene-04-call-waiter-customer-raised-hand.webp','Cliente levantando a mão para pedir atendimento',...customerSize,{left:.054,top:.008,right:.946,bottom:.991}),
        enjoy:image('scene-07-enjoy-customer-eating-sushi.webp','Cliente aproveitando a refeição',...customerSize,{left:.053,top:.008,right:.943,bottom:.985})
      },
      v02:{
        welcome:image('scene-01-welcome-customer-seated-facing-left-v02.webp','Cliente sentada recebendo a equipe',...customerSize,{left:.053,top:.011,right:.942,bottom:.982}),
        qrScan:image('scene-02-qr-scan-customer-seated-facing-left-v02.webp','Cliente consultando o QR Code no celular',...customerSize,{left:.053,top:.010,right:.942,bottom:.984}),
        browsing:image('scene-03-menu-customer-browsing-facing-left-v02.webp','Cliente explorando o cardápio no celular',...customerSize,{left:.037,top:.012,right:.968,bottom:.989}),
        callWaiter:image('scene-04-call-waiter-customer-raised-hand-v02.webp','Cliente levantando a mão para pedir atendimento',...customerSize,{left:.053,top:.008,right:.947,bottom:.989}),
        enjoy:image('scene-07-enjoy-customer-eating-sushi-v02.webp','Cliente aproveitando a refeição',...customerSize,{left:.053,top:.008,right:.948,bottom:.978})
      }
    }
  },
  waiter:{
    actions:['welcome','carryingTray'],
    variants:{
      v01:{
        welcome:image('scene-01-welcome-waiter-facing-right.webp','Garçom se aproximando do cliente',...waiterSize,{left:.153,top:.007,right:.877,bottom:.993}),
        carryingTray:image('scene-04-call-waiter-carrying-tray.webp','Garçom passando com bebidas na bandeja',...waiterSize,{left:.065,top:.007,right:.873,bottom:.991})
      },
      v02:{
        welcome:image('scene-01-welcome-waiter-facing-right-v02.webp','Garçonete se aproximando do cliente',...waiterSize,{left:.189,top:.011,right:.883,bottom:.993}),
        carryingTray:image('scene-04-call-waiter-carrying-tray-v02.webp','Garçonete passando com bebidas na bandeja',...waiterSize,{left:.065,top:.014,right:.886,bottom:.988})
      }
    }
  },
  chef:{
    actions:['preparing'],
    variants:{
      v01:{preparing:image('scene-05-kitchen-sushi-chef-preparing-temaki.webp','Sushiwoman preparando temaki',...waiterSize,{left:.113,top:.010,right:.936,bottom:.993})},
      v02:{preparing:image('scene-05-kitchen-sushi-chef-preparing-temaki-v02.webp','Sushiman preparando temaki',...waiterSize,{left:.105,top:.014,right:.937,bottom:.994})}
    }
  }
};

export const landingCastRoles=['customer','waiter','chef'];

export function completeVariants(role){
  const entry=landingCharacterCatalogue[role];
  if(!entry)return [];
  return Object.entries(entry.variants)
    .filter(([,actions])=>entry.actions.every(action=>actions[action]?.src))
    .map(([variant])=>variant)
    .sort();
}

export function characterAsset(cast,role,action){
  const variant=cast?.[role];
  const entry=landingCharacterCatalogue[role];
  if(!variant||!entry?.actions.includes(action))return null;
  const asset=entry.variants[variant]?.[action];
  return asset?{...asset,role,variant,action}:null;
}

export const landingCharacterAssetFiles=Object.entries(landingCharacterCatalogue).flatMap(([role,entry])=>
  Object.entries(entry.variants).flatMap(([variant,actions])=>Object.entries(actions).map(([action,asset])=>({
    path:`public${asset.src}`,
    ...asset,
    role,
    variant,
    action
  })))
);
