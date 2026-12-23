const phone=(frame,{start,end,transition})=>({aspectRatio:0.48,start:{...start,width:start.height*0.48/(frame.width/frame.height)},end:{...end,width:end.height*0.48/(frame.width/frame.height)},screen:{x:0.065,y:0.045,width:0.87,height:0.91},transition});
const desktopFrame={width:1920,height:1080},mobileFrame={width:1080,height:1920};

export const landingAssetManifest={
  version:1,
  variants:{
    table:{
      desktop:{variant:'table-desktop',status:'pending',video:null,poster:null,frame:desktopFrame,phone:phone(desktopFrame,{start:{x:0.71,y:0.20,height:0.58},end:{x:0.39,y:0.08,height:0.82},transition:{start:0.76,end:0.94}})},
      mobile:{variant:'table-mobile',status:'pending',video:null,poster:null,frame:mobileFrame,phone:phone(mobileFrame,{start:{x:0.67,y:0.32,height:0.30},end:{x:0.30,y:0.16,height:0.46},transition:{start:0.70,end:0.92}})}
    },
    cards:{
      desktop:{variant:'cards-desktop',status:'pending',video:null,poster:null,frame:desktopFrame,phone:phone(desktopFrame,{start:{x:0.71,y:0.20,height:0.58},end:{x:0.39,y:0.08,height:0.82},transition:{start:0.76,end:0.94}})},
      mobile:{variant:'cards-mobile',status:'pending',video:null,poster:null,frame:mobileFrame,phone:phone(mobileFrame,{start:{x:0.67,y:0.32,height:0.30},end:{x:0.30,y:0.16,height:0.46},transition:{start:0.70,end:0.92}})}
    }
  }
};

export function validateLandingAsset(asset){
  const g=asset?.phone;if(!asset?.frame?.width||!asset?.frame?.height||!g||!Number.isFinite(g.aspectRatio)||g.aspectRatio<=0)return false;
  const boxes=[g.start,g.end,g.screen],validBox=box=>box&&['x','y','width','height'].every(key=>Number.isFinite(box[key])&&box[key]>=0&&box[key]<=1)&&box.x+box.width<=1&&box.y+box.height<=1;
  return boxes.every(validBox)&&Number.isFinite(g.transition?.start)&&Number.isFinite(g.transition?.end)&&g.transition.start>=0&&g.transition.end<=1&&g.transition.start<g.transition.end;
}
