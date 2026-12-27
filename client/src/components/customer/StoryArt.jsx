import {useState} from 'react';
export default function StoryArt({scene,hero=false,layers=scene.layers||[],passers=[],activePhase}){
  const [failed,setFailed]=useState({});
  const layerId=layer=>`${layer.asset.src}|${layer.slot}|${layer.servicePasser||''}`;
  const visibleLayers=layers.filter(layer=>!failed[layerId(layer)]),visiblePassers=passers.filter(layer=>!failed[layerId(layer)]);
  if(!visibleLayers.length&&!visiblePassers.length)return null;
  const baseline=Math.max(...[...visibleLayers,...visiblePassers].map(layer=>layer.asset.visibleBounds?.bottom??1));
  const sceneName=scene.id==='request-service'?'problem':scene.id.startsWith('service-')?scene.id.replace('service-',''):'';
  const layerNode=(layer,animate=true)=>{
    const asset=layer.asset,shift=Math.max(0,(baseline-(asset.visibleBounds?.bottom??baseline))*(layer.slot==='customer'&&['welcome','landing-hero','request-service'].includes(scene.id)?.77:1)*100),scale=Number.isFinite(Number(asset.scale))?asset.scale:1;
    const passing=Boolean(layer.servicePasser&&scene.passersActive);
    const id=layerId(layer),objectId=`${id}|object|${layer.object?.slot||''}`;
    return <div className={`story-slot story-slot--${layer.slot}`} style={{'--baseline-shift':`-${shift.toFixed(2)}%`}} data-story-slot key={id}><div className="story-motion" data-story-motion={animate?'':undefined} data-static-scene={!animate?'':undefined} data-enter={layer.enter||'up'} data-service-passer={layer.servicePasser} data-cast-role={asset.role||'shared'} data-cast-variant={asset.variant||'shared'} data-cast-action={asset.action||layer.object?.slot||''} style={{'--character-scale':scale,...(passing?{opacity:1,visibility:'visible',animation:`service-passer-${layer.servicePasser} 5.6s ease-in-out ${layer.servicePasser==='left-to-right'?'6.4s':'.75s'} both`}:{})}}><div className="story-scale"><div className="story-parallax" data-static-scene={!animate?'':undefined}><img src={asset.src} alt={asset.alt} width={asset.width} height={asset.height} fetchPriority={hero?'high':undefined} loading={hero?'eager':'lazy'} decoding="async" data-story-layer onError={()=>setFailed(current=>({...current,[id]:true}))}/></div></div>{layer.object&&!failed[objectId]&&<div className={`story-object story-object--${layer.object.slot}`}><img src={layer.object.asset.src} alt={layer.object.asset.alt} width={layer.object.asset.width} height={layer.object.asset.height} loading="lazy" decoding="async" onError={()=>setFailed(current=>({...current,[objectId]:true}))}/></div>}</div></div>;
  };
  return <figure className={`story-art story-art--${scene.id}`} data-story-art={sceneName?'':undefined} data-service-scene={sceneName||undefined} aria-label="Ilustração da cena" style={activePhase!==undefined?{opacity:activePhase===sceneName?1:0,visibility:activePhase===sceneName?'visible':'hidden'}:undefined}>{visibleLayers.map(layer=>layerNode(layer,!scene.staticArt))}{visiblePassers.map(layer=>layerNode(layer,false))}</figure>;
}

