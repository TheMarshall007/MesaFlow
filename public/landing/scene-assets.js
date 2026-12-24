import {landingCharacterAssetFiles} from './character-assets.js';

export const landingSceneAssets={
  qrTableCard:{src:'/images/landing/shared/scene-02-qr-scan-table-card.webp',alt:'Suporte de mesa com QR Code',width:1312,height:1199,aspectRatio:1312/1199,visibleBounds:{left:.173,top:.093,right:.829,bottom:.897},format:'webp',transparent:true}
};

export const landingAssetFiles=[...landingCharacterAssetFiles,{path:`public${landingSceneAssets.qrTableCard.src}`,...landingSceneAssets.qrTableCard,role:'shared',variant:null,action:'qrTableCard'}];
