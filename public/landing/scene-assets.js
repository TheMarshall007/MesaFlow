const asset=(filename,alt,width,height)=>({src:`/images/landing/${filename}`,alt,width,height,aspectRatio:width/height,format:'webp',transparent:true});

export const landingSceneAssets={
  welcomeCustomer:asset('scene-01-welcome-customer-seated-facing-left.webp','Cliente acomodado à mesa',1312,1199),
  welcomeWaiter:asset('scene-01-welcome-waiter-facing-right.webp','Garçom se aproximando para receber o cliente',1024,1536),
  qrCustomer:asset('scene-02-qr-scan-customer-seated-facing-left.webp','Cliente usando o celular à mesa',1312,1199),
  qrTableCard:asset('scene-02-qr-scan-table-card.webp','Suporte de mesa com QR Code',1312,1199),
  menuCustomer:asset('scene-03-menu-customer-browsing-facing-left.webp','Cliente consultando o cardápio no celular',1312,1199),
  waiterTray:asset('scene-04-call-waiter-carrying-tray.webp','Garçom levando bebidas até a mesa',1024,1536),
  raisedHand:asset('scene-04-call-waiter-customer-raised-hand.webp','Cliente sinalizando que precisa de atendimento',1312,1199),
  chef:asset('scene-05-kitchen-sushi-chef-preparing-temaki.webp','Sushiman preparando um temaki',1024,1536),
  enjoying:asset('scene-07-enjoy-customer-eating-sushi.webp','Cliente aproveitando a refeição',1312,1199)
};

export const landingAssetFiles=Object.values(landingSceneAssets).map(({src,...metadata})=>({path:`public${src}`,src,...metadata}));
