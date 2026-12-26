import {useEffect,useRef,useState} from 'react';
import {getLandingScenes} from '../../../../public/landing/narrative-story.js';
import {characterAsset} from '../../../../public/landing/character-assets.js';
import {resolveLandingCharacterCast} from '../../../../public/landing/character-cast.js';
import {LANDING_ART_STYLE} from '../../../../public/landing/art-style.js';
import {money} from '../../../../public/shared/formatting.js';

function StoryArt({scene,hero=false,layers=scene.layers||[],passers=[],activePhase}){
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

function StoryPhone({mode,restaurant,categories,products}){
  const [category,setCategory]=useState('all'),[detail,setDetail]=useState(null),[selected,setSelected]=useState(false),[confirmed,setConfirmed]=useState(false);
  const product=products.find(item=>item.kind!=='festival'&&/temaki/i.test(item.name))||products.find(item=>item.kind!=='festival')||products[0];
  const visible=category==='all'?products:products.filter(item=>Number(item.category_id)===Number(category));
  const categoryName=categories.find(item=>String(item.id)===String(category))?.name||'Destaques';
  const demoProduct=(item,selectable=false)=><article className="product-card demo-product-card" key={item.id}>{item.imageUrl&&<img className="product-photo" src={item.imageUrl} alt={item.name} loading="lazy"/>}<div className="product-top"><div><h3>{item.name}</h3><p>{item.description}</p></div><span className="price">{money(item.price_cents)}</span></div><div className="product-bottom"><span className="subtle">{item.kind==='festival'?'Por pessoa':'Da casa'}</span><button className="button ghost small" type="button" onClick={()=>selectable?setSelected(true):setDetail(item)}>{selectable?'Selecionar item':'Detalhes'}</button></div></article>;
  return <div className="demo-phone" aria-label="Demonstração interativa do aplicativo"><div className="demo-phone-hardware"><span className="demo-phone-speaker"/><span className="demo-phone-camera"/></div><div className="demo-phone-screen">
    <header className="demo-menu-header"><span className="demo-menu-logo">{restaurant.logoUrl?<img src={restaurant.logoUrl} alt=""/>:'MF'}</span><div><strong>{restaurant.name}</strong><small>{mode==='order'?'Pedido na comanda':mode==='tracking'?'Minha comanda':'Cardápio da casa'}</small></div><span className="demo-menu-status">{mode==='menu'?'CONSULTA':mode==='order'?'PRÉVIA':'EXEMPLO'}</span></header>
    {mode==='menu'?<><nav className="demo-category-nav" aria-label="Categorias da prévia">{[{id:'all',name:'Destaques'},...categories].map(item=><button type="button" key={item.id} className={String(category)===String(item.id)?'is-active':''} onClick={()=>{setCategory(item.id);setDetail(null);}}>{item.name}</button>)}</nav><div className="demo-menu-content"><div className="demo-menu-heading"><p className="eyebrow">FEITO NA CASA</p><h3>{categoryName}</h3><p>Conheça os sabores da casa com calma.</p></div>{products.some(item=>item.kind==='festival')&&<p className="demo-festival-note">Itens do festival identificados no cardápio</p>}<div className="product-grid demo-product-list">{visible.map(item=>demoProduct(item))}</div>{detail&&<section className="demo-product-detail"><button className="demo-detail-back" onClick={()=>setDetail(null)}>← Voltar ao cardápio</button>{detail.imageUrl&&<img src={detail.imageUrl} alt={detail.name}/>}<p className="eyebrow">ESPECIALIDADE</p><h4>{detail.name}</h4><p>{detail.description}</p><strong>{money(detail.price_cents)}</strong><small>Esta é uma demonstração de consulta. Acesse sua comanda pelo QR Code para fazer pedidos.</small></section>}<p className="demo-readonly-note">Demonstração somente para consulta · nenhum pedido é enviado</p></div></>:mode==='order'?<div className="demo-preview-content"><p className="eyebrow">ESCOLHA UM ITEM</p>{product?demoProduct(product,true):<p className="demo-menu-empty">Nenhum item disponível para demonstrar.</p>}<div className="demo-preview-summary"><div><span>Resumo do pedido</span><strong>{product?.name||'—'}</strong></div><div><span>Quantidade</span><strong>1 unidade</strong></div><div><span>Total estimado</span><strong>{money(product?.price_cents||0)}</strong></div></div><button className="button primary full" disabled={!selected||confirmed} onClick={()=>setConfirmed(true)}>{confirmed?'Pedido de exemplo confirmado':'Confirmar exemplo'}</button><p className="demo-readonly-note">{confirmed?'Prévia confirmada localmente. Nenhum pedido real foi enviado.':'Simulação local · nada será enviado à cozinha ou à comanda.'}</p></div>:<div className="demo-preview-content"><p className="eyebrow">PEDIDOS REALIZADOS</p><article className="row demo-order-row"><div className="row-main"><div className="row-title">Pedido de exemplo <span className="status preparing">Em preparo</span></div><div className="row-sub">1× {product?.name||'Item da casa'}</div></div><strong>{money(product?.price_cents||0)}</strong></article><div className="demo-preview-summary"><div><span>Itens consumidos</span><strong>{product?.name||'—'}</strong></div><div><span>Valor individual</span><strong>{money(product?.price_cents||0)}</strong></div><div className="cart-total"><span>Total estimado da comanda</span><strong>{money(product?.price_cents||0)}</strong></div></div><p className="demo-readonly-note">Estado ilustrativo · não representa pedido, cliente ou comanda reais.</p></div>}
  </div></div>;
}

function ServiceDemo({scene}){
  const [phase,setPhase]=useState('problem'),[progress,setProgress]=useState(0),[cycle,setCycle]=useState(0),root=useRef(null);
  useEffect(()=>{
    const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;
    let timers=new Set(),interval=null,visible=false,disposed=false;
    const clearTimers=()=>{for(const timer of timers)clearTimeout(timer);timers.clear();if(interval){clearInterval(interval);interval=null;}};
    const schedule=(callback,delay)=>{const timer=setTimeout(()=>{timers.delete(timer);if(!disposed)callback();},delay);timers.add(timer);};
    const run=()=>{
      clearTimers();setCycle(value=>value+1);setPhase('problem');setProgress(0);const startedAt=Date.now();
      if(!reduced)interval=setInterval(()=>setProgress(value=>Math.max(value,Math.min(100,(Date.now()-startedAt)/220))),100);
      const change=(next,at)=>schedule(()=>{setPhase(next);if(reduced)setProgress(({sent:56,claimed:69,arrived:82})[next]);},at);
      change('sent',12200);change('claimed',15000);change('arrived',17800);
      schedule(()=>{if(interval){clearInterval(interval);interval=null;}setPhase('problem');setProgress(100);if(!reduced&&visible)schedule(run,1000);},22000);
    };
    const observer=!reduced&&'IntersectionObserver'in window?new IntersectionObserver(entries=>{
      if(entries[0]?.isIntersecting){if(!visible){visible=true;run();}}
      else if(visible){visible=false;clearTimers();setPhase('problem');setProgress(0);}
    },{threshold:.3}):null;
    if(observer&&root.current)observer.observe(root.current);else if(!reduced){visible=true;run();}
    return()=>{disposed=true;visible=false;clearTimers();observer?.disconnect();};
  },[]);
  const label={problem:'Solicitar atendimento',sent:'Chamado enviado · aguardando atendimento',claimed:'Atendente a caminho',arrived:'Atendimento concluído'}[phase];
  const advancePreview=()=>{if(phase!=='problem')return;setPhase('sent');setProgress(value=>Math.max(value,56));};
  return <><div className="service-demo" data-service-demo data-service-cycle={cycle} ref={root}><div className="service-steps"><p><strong>1 · O problema</strong><span>Você tenta chamar enquanto o atendente está ocupado.</span></p><p><strong>2 · Pelo celular</strong><span>Peça atendimento sem precisar levantar a mão.</span></p></div><p className="service-demo-kicker">PRÉVIA DO APLICATIVO</p><button className={`call-button service-demo-button ${phase==='sent'?'is-demo-pressed':''}`} type="button" aria-pressed={phase==='sent'||phase==='claimed'} aria-describedby="service-demo-note" onClick={advancePreview}>{label}</button><p className="service-demo-status" id="service-demo-note" aria-live="polite">{phase==='problem'?'Demonstração automática · nenhum chamado real será enviado.':phase==='sent'?'Chamado de exemplo enviado. Nenhum chamado real foi enviado.':phase==='claimed'?'Exemplo: a equipe está a caminho. Nenhum chamado real foi enviado.':'Exemplo concluído. Nenhum chamado real foi enviado.'}</p><div className="service-demo-progress" role="progressbar" aria-label="Progresso da demonstração" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress)}><span style={{width:`${progress}%`}}/></div></div><div className="story-service-visual" data-story-reveal data-service-visual data-service-phase={phase}><StoryArt scene={{...scene,id:'request-service'}} layers={scene.layers} activePhase={phase==='problem'?'problem':'hidden'}/><StoryArt scene={{...scene,id:'service-passers',passersActive:phase==='problem'}} layers={[]} passers={scene.passers} activePhase={phase==='problem'?'passers':'hidden'}/><StoryArt scene={{...scene,id:'service-waiting'}} layers={scene.waitingLayers} activePhase={phase==='sent'||phase==='claimed'?'waiting':'hidden'}/><StoryArt scene={{...scene,id:'service-arrival'}} layers={scene.arrivalLayers} activePhase={phase==='arrived'?'arrival':'hidden'}/></div></>;
}

function LandingStorySection({scene,hero=false,closing=false,restaurant,categories,products,onCatalogue,onQr}){
  const classes=['story-section',`story-section--${hero?'hero':closing?'closing':scene.layout}`,`story-section--${scene.align||'center'}`];
  const artwork=scene.interactive?<div className="story-showcase" data-story-reveal><StoryArt scene={scene}/><div className="story-phone-wrap"><div className="story-phone-halo" aria-hidden="true"/><div className="story-phone-mount"><StoryPhone mode="menu" restaurant={restaurant} categories={categories} products={products}/></div></div></div>:scene.demo?<div className="story-demo-showcase" data-story-reveal><div className="story-phone-wrap"><div className="story-phone-halo" aria-hidden="true"/><div className="story-phone-mount"><StoryPhone mode={scene.demo} restaurant={restaurant} categories={categories} products={products}/></div></div></div>:scene.serviceScene?null:<StoryArt scene={scene}/>;
  const actions=scene.actions||[];
  return <section className={classes.join(' ')} id={scene.id} data-story-section><div className="story-section-inner"><div className="story-copy" data-story-reveal>{scene.number&&<p className="story-number">{scene.number}</p>}<p className="eyebrow">{scene.eyebrow||'NA CASA'}</p><h2>{Array.isArray(scene.title)?scene.title.map(line=><span key={line}>{line}</span>):scene.title}</h2><p className="story-description">{scene.description}</p>{actions.length>0&&<div className="story-actions">{actions.map(action=><button className={`button ${action.primary?'primary':'ghost'}`} type="button" key={`${scene.id}-${action.id}`} onClick={action.id==='catalogue'?onCatalogue:onQr}>{action.label}</button>)}</div>}</div>{scene.modes&&<div className="story-modes" data-story-reveal>{scene.modes.map(mode=><article className="story-mode" key={mode.label}>{mode.image&&<img className="story-mode-photo" src={mode.image} alt={mode.imageAlt||mode.label} loading="lazy" decoding="async"/>}<p className="story-mode-label">{mode.label}</p><p>{mode.description}</p></article>)}</div>}{scene.serviceScene&&<ServiceDemo scene={scene}/ >}{!scene.modes&&!scene.serviceScene&&artwork}</div></section>;
}

export default function LandingStory({data,onQr}){
  const [cast,setCast]=useState({customer:'v01',waiter:'v01',chef:'v01'}),[catalogueCategory,setCatalogueCategory]=useState('all'),[catalogueDetail,setCatalogueDetail]=useState(null),root=useRef(null),reduced=useRef(false);
  useEffect(()=>{let active=true;resolveLandingCharacterCast({restaurantSlug:data.restaurant.slug}).then(next=>{if(active)setCast(next);}).catch(()=>{});return()=>{active=false;};},[data.restaurant.slug]);
  useEffect(()=>{
    const node=root.current;
    if(!node)return;
    reduced.current=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;
    let frame=0,gsap=null,trigger=null;
    const update=()=>{
      window.cancelAnimationFrame(frame);
      frame=window.requestAnimationFrame(()=>{
        const thread=node.querySelector('.story-thread');
        if(!thread)return;
        const rect=node.getBoundingClientRect(),travel=Math.max(1,node.scrollHeight-window.innerHeight);
        const progress=Math.max(0,Math.min(1,(window.scrollY+window.innerHeight-rect.top)/travel));
        thread.style.setProperty('--story-progress',String(progress));
      });
    };
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update,{passive:true});
    update();
    const load=src=>new Promise((resolve,reject)=>{
      const existing=document.querySelector(`script[data-react-story-gsap="${src}"]`);
      if(existing){if(window.gsap&&window.ScrollTrigger)return resolve();existing.addEventListener('load',resolve,{once:true});existing.addEventListener('error',reject,{once:true});return;}
      const script=document.createElement('script');script.src=src;script.async=true;script.dataset.reactStoryGsap=src;script.onload=resolve;script.onerror=reject;document.head.append(script);
    });
    if(!reduced.current)(async()=>{
      try{
        await load('/vendor/gsap/3.15.1/gsap.min.js');
        await load('/vendor/gsap/3.15.1/ScrollTrigger.min.js');
        if(!node.isConnected)return;
        gsap=window.gsap;trigger=window.ScrollTrigger;gsap.registerPlugin(trigger);
        node.querySelectorAll('[data-story-reveal]').forEach(element=>gsap.fromTo(element,{autoAlpha:0,y:18},{autoAlpha:1,y:0,duration:.65,ease:'power2.out',immediateRender:false,scrollTrigger:{trigger:element,start:'top 88%',toggleActions:'play none none none'}}));
        node.querySelectorAll('[data-story-motion]').forEach(element=>{
          const direction=element.dataset.enter,offset=direction==='left'?-26:direction==='right'?26:0;
          gsap.fromTo(element,{x:offset,y:direction==='up'?16:0,autoAlpha:0,scale:.985},{x:0,y:0,autoAlpha:1,scale:1,duration:.75,ease:'power2.out',immediateRender:false,scrollTrigger:{trigger:element.closest('[data-story-section]'),start:'top 82%',toggleActions:'play none none none'}});
        });
        node.querySelectorAll('.story-parallax:not([data-static-scene])').forEach(element=>gsap.fromTo(element,{y:6},{y:-6,ease:'none',scrollTrigger:{trigger:element.closest('[data-story-section]'),start:'top bottom',end:'bottom top',scrub:.8}}));
      }catch{node.querySelectorAll('[data-story-reveal],[data-story-motion]').forEach(element=>{element.style.opacity='';element.style.visibility='';element.style.transform='';});}
    })();
    return()=>{window.removeEventListener('scroll',update);window.removeEventListener('resize',update);window.cancelAnimationFrame(frame);if(gsap&&trigger)gsap.getAll().forEach(animation=>{if(animation.scrollTrigger?.trigger&&node.contains(animation.scrollTrigger.trigger)){animation.scrollTrigger.kill();animation.kill();}});};
  },[data.restaurant.slug]);  const qrMode=data.qrMode==='cards'?'cards':'table',products=data.products,selectedCatalogueCategory=data.categories.find(category=>String(category.id)===catalogueCategory),visibleCatalogueProducts=catalogueCategory==='all'?products:products.filter(product=>String(product.category_id)===catalogueCategory),scenes=getLandingScenes({qrMode,hasFestival:products.some(product=>product.kind==='festival'),cast,products,artStyle:LANDING_ART_STYLE});
  const hero={id:'landing-hero',layout:'hero',align:'left',eyebrow:'BEM-VINDO À CASA',title:['Mais sabor.','Menos espera.'],description:'Uma boa mesa, os sabores que você gosta e tempo para aproveitar.',actions:[{id:'catalogue',label:'Conheça o cardápio',primary:true},{id:'qr',label:'Acessar minha comanda'}],layers:[{asset:characterAsset(cast,'customer','welcome',LANDING_ART_STYLE),slot:'customer',enter:'right'}]};
  const closing={id:'story-ending',layout:'closing',align:'center',eyebrow:'A MESA ESTÁ PRONTA',title:'Agora é só aproveitar.',description:'Escolha seus favoritos, saboreie cada momento e conte com a equipe sempre que precisar.',actions:[{id:'catalogue',label:'Ver cardápio da casa',primary:true},{id:'qr',label:'Acessar minha comanda'}]};
  const goCatalogue=()=>document.getElementById('landing-catalogue')?.scrollIntoView({behavior:reduced.current?'auto':'smooth',block:'start'});
  return <main className="landing-experience" data-landing-story data-art-style={LANDING_ART_STYLE} ref={root}>
    <div className="story-thread" aria-hidden="true"><span/></div>
    <LandingStorySection scene={hero} hero restaurant={data.restaurant} categories={data.categories} products={products} onCatalogue={goCatalogue} onQr={onQr}/>
    {scenes.map(scene=><LandingStorySection key={scene.id} scene={scene} restaurant={data.restaurant} categories={data.categories} products={products} onCatalogue={goCatalogue} onQr={onQr}/>)}
    <LandingStorySection scene={closing} closing restaurant={data.restaurant} categories={data.categories} products={products} onCatalogue={goCatalogue} onQr={onQr}/>
    <section className="landing-catalogue" id="landing-catalogue">
      <header className="catalogue-intro" data-story-reveal><p className="eyebrow">UM PRIMEIRO OLHAR</p><h2>Os sabores da casa.</h2><p>Conheça pratos, categorias e valores antes de acessar sua comanda.</p></header>
      <div className="landing-full-menu">
        <nav className="demo-category-nav" aria-label="Categorias do cardápio">
          <button type="button" className={catalogueCategory==='all'?'is-active':''} aria-pressed={catalogueCategory==='all'} onClick={()=>{setCatalogueCategory('all');setCatalogueDetail(null);}}>Destaques</button>
          {data.categories.map(category=><button key={category.id} type="button" className={catalogueCategory===String(category.id)?'is-active':''} aria-pressed={catalogueCategory===String(category.id)} onClick={()=>{setCatalogueCategory(String(category.id));setCatalogueDetail(null);}}>{category.name}</button>)}
        </nav>
        <section className="menu-section" aria-labelledby="landing-catalogue-category">
          <header className="section-heading"><h2 id="landing-catalogue-category">{selectedCatalogueCategory?.name||'Destaques'}</h2></header>
          <div className="product-grid demo-product-list">
            {visibleCatalogueProducts.length?visibleCatalogueProducts.map(product=><article className="product-card demo-product-card" key={product.id}>
              {product.imageUrl&&<img className="product-photo" src={product.imageUrl} alt={product.name} loading="lazy"/>}
              <div className="product-top"><div><h3>{product.name}</h3><p>{product.description}</p></div><span className="price">{product.price_cents?money(product.price_cents):'Incluso'}</span></div>
              <div className="product-bottom"><span className="subtle">{product.kind==='festival'?'Por pessoa':'Especialidade da casa'}</span><button className="button ghost small" type="button" aria-label={`Detalhes de ${product.name}`} onClick={()=>setCatalogueDetail(product)}>Detalhes</button></div>
            </article>):<p className="demo-menu-empty">Nenhum produto disponível nesta categoria.</p>}
          </div>
          {catalogueDetail&&<section className="demo-product-detail landing-product-detail" aria-label="Detalhes do produto" aria-live="polite">
            <button className="demo-detail-back" type="button" onClick={()=>setCatalogueDetail(null)}>← Voltar ao cardápio</button>
            {catalogueDetail.imageUrl&&<img src={catalogueDetail.imageUrl} alt={catalogueDetail.name} loading="lazy"/>}
            <p className="eyebrow">{data.categories.find(category=>String(category.id)===String(catalogueDetail.category_id))?.name||'ESPECIALIDADE DA CASA'}</p>
            <h3>{catalogueDetail.name}</h3><p>{catalogueDetail.description}</p><strong>{catalogueDetail.price_cents?money(catalogueDetail.price_cents):'Incluso'}</strong>
            <small>Para pedir este item, acesse sua comanda pelo QR Code da mesa ou pelo cartão da equipe.</small>
          </section>}
        </section>
      </div>
      <p className="catalogue-qr-hint">Para pedir, acesse sua comanda pelo QR Code da mesa ou pelo cartão da equipe.</p>
    </section>
  </main>;
}
