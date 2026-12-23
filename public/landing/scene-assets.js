const asset=(filename,alt,width,height)=>({src:`/images/landing/${filename}`,alt,aspectRatio:width/height,width,height,format:'webp',transparent:true});

export const landingSceneAssets={
  hero:asset('hero-restaurant.webp','Ilustração ampla do ambiente do restaurante',1920,1200),
  welcome:asset('scene-01-welcome.webp','Garçom recebendo um cliente à mesa',1500,1200),
  qrTable:asset('scene-02-qr-table.webp','Cliente usando o celular para escanear o QR Code fixo na mesa',1500,1200),
  qrCard:asset('scene-02-qr-card.webp','Cliente escaneando o QR Code do cartão entregue pela equipe',1500,1200),
  menu:asset('scene-03-menu.webp','Cliente conhecendo os pratos no celular',1500,1200),
  order:asset('scene-04-order.webp','Cliente confirmando sua escolha no cardápio',1500,1200),
  kitchen:asset('scene-05-kitchen.webp','Sushiman preparando um pedido na cozinha',1500,1200),
  delivery:asset('scene-06-delivery.webp','Garçom servindo pratos ao cliente',1500,1200),
  enjoy:asset('scene-07-enjoy.webp','Cliente aproveitando a refeição à mesa',1500,1200)
};

export const landingAssetFiles=Object.values(landingSceneAssets).map(({src,...metadata})=>({path:`public${src}`,src,...metadata}));

export function qrSceneAsset(qrMode){return qrMode==='cards'?landingSceneAssets.qrCard:landingSceneAssets.qrTable;}
