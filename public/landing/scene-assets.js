const asset=(filename,alt,width,height,visibleBounds)=>({src:`/images/landing/${filename}`,alt,width,height,aspectRatio:width/height,visibleBounds,format:'webp',transparent:true});

export const landingSceneAssets={
  welcomeCustomer:asset('scene-01-welcome-customer-seated-facing-left.webp','Cliente acomodado à mesa',1312,1199,{left:.055,top:.011,right:.941,bottom:.983}),
  welcomeWaiter:asset('scene-01-welcome-waiter-facing-right.webp','Garçom se aproximando para receber o cliente',1024,1536,{left:.153,top:.007,right:.877,bottom:.993}),
  qrCustomer:asset('scene-02-qr-scan-customer-seated-facing-left.webp','Cliente usando o celular à mesa',1312,1199,{left:.053,top:.011,right:.941,bottom:.983}),
  qrTableCard:asset('scene-02-qr-scan-table-card.webp','Suporte de mesa com QR Code',1312,1199,{left:.173,top:.093,right:.829,bottom:.897}),
  menuCustomer:asset('scene-03-menu-customer-browsing-facing-left.webp','Cliente consultando o cardápio no celular',1312,1199,{left:.040,top:.015,right:.967,bottom:.991}),
  waiterTray:asset('scene-04-call-waiter-carrying-tray.webp','Garçom levando bebidas até a mesa',1024,1536,{left:.065,top:.007,right:.873,bottom:.991}),
  raisedHand:asset('scene-04-call-waiter-customer-raised-hand.webp','Cliente sinalizando que precisa de atendimento',1312,1199,{left:.054,top:.008,right:.947,bottom:.991}),
  chef:asset('scene-05-kitchen-sushi-chef-preparing-temaki.webp','Sushiman preparando um temaki',1024,1536,{left:.113,top:.010,right:.936,bottom:.994}),
  enjoying:asset('scene-07-enjoy-customer-eating-sushi.webp','Cliente aproveitando a refeição',1312,1199,{left:.053,top:.008,right:.944,bottom:.985})
};

export const landingAssetFiles=Object.values(landingSceneAssets).map(({src,...metadata})=>({path:`public${src}`,src,...metadata}));
