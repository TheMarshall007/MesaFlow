import StoryScene from './StoryScene.jsx';
import {useEffect,useRef,useState} from 'react';
import {getLandingScenes} from '../../../../public/landing/narrative-story.js';
import {characterAsset} from '../../../../public/landing/character-assets.js';
import {resolveLandingCharacterCast} from '../../../../public/landing/character-cast.js';
import {LANDING_ART_STYLE} from '../../../../public/landing/art-style.js';
import {money} from '../../../../public/shared/formatting.js';

export default function LandingStory({data,onQr}){
  const [cast,setCast]=useState({customer:'v01',waiter:'v01',chef:'v01'}),[catalogueCategory,setCatalogueCategory]=useState('all'),[catalogueDetail,setCatalogueDetail]=useState(null),root=useRef(null),reduced=useRef(false);
  useEffect(()=>{let active=true;resolveLandingCharacterCast({restaurantSlug:data.restaurant.slug}).then(next=>{if(active)setCast(next);}).catch(()=>{});return()=>{active=false;};},[data.restaurant.slug]);
  useEffect(()=>{
    const node=root.current;
    if(!node)return;
    reduced.current=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches||false;
    let gsap=null,trigger=null;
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
    return()=>{if(gsap&&trigger)gsap.getAll().forEach(animation=>{if(animation.scrollTrigger?.trigger&&node.contains(animation.scrollTrigger.trigger)){animation.scrollTrigger.kill();animation.kill();}});};
  },[data.restaurant.slug]);  const qrMode=data.qrMode==='cards'?'cards':'table',products=data.products,selectedCatalogueCategory=data.categories.find(category=>String(category.id)===catalogueCategory),visibleCatalogueProducts=catalogueCategory==='all'?products:products.filter(product=>String(product.category_id)===catalogueCategory),scenes=getLandingScenes({qrMode,hasFestival:products.some(product=>product.kind==='festival'),cast,products,artStyle:LANDING_ART_STYLE});
  const hero={id:'landing-hero',layout:'hero',align:'left',eyebrow:'BEM-VINDO À CASA',title:['Mais sabor.','Menos espera.'],description:'Uma boa mesa, os sabores que você gosta e tempo para aproveitar.',actions:[{id:'catalogue',label:'Conheça o cardápio',primary:true},{id:'qr',label:'Acessar minha comanda'}],layers:[{asset:characterAsset(cast,'customer','welcome',LANDING_ART_STYLE),slot:'customer',enter:'right'}]};
  const closing={id:'story-ending',layout:'closing',align:'center',eyebrow:'A MESA ESTÁ PRONTA',title:'Agora é só aproveitar.',description:'Escolha seus favoritos, saboreie cada momento e conte com a equipe sempre que precisar.',actions:[{id:'catalogue',label:'Ver cardápio da casa',primary:true},{id:'qr',label:'Acessar minha comanda'}]};
  const goCatalogue=()=>document.getElementById('landing-catalogue')?.scrollIntoView({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
  return <main className="landing-experience" data-landing-story data-art-style={LANDING_ART_STYLE} ref={root}>
    <StoryScene scene={hero} hero restaurant={data.restaurant} categories={data.categories} products={products} onCatalogue={goCatalogue} onQr={onQr}/>
    {scenes.map(scene=><StoryScene key={scene.id} scene={scene} restaurant={data.restaurant} categories={data.categories} products={products} onCatalogue={goCatalogue} onQr={onQr}/>)}
    <StoryScene scene={closing} closing restaurant={data.restaurant} categories={data.categories} products={products} onCatalogue={goCatalogue} onQr={onQr}/>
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
