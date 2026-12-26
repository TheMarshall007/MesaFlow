import {useEffect,useMemo,useState} from 'react';
import {money} from '../../../../public/shared/formatting.js';
import {requestJson} from '../../services/api.js';
import {applyBrandTheme} from '../../services/brand/applyBrandTheme.js';
import QrScannerDialog from '../../components/customer/QrScannerDialog.jsx';

export default function RestaurantLandingPage({route}){
  const [data,setData]=useState(null),[error,setError]=useState(''),[selectedCategory,setSelectedCategory]=useState('all'),[query,setQuery]=useState(''),[scannerOpen,setScannerOpen]=useState(false);
  async function load(){setError('');try{const result=await requestJson(`/api/public/${encodeURIComponent(route.slug)}/landing`);setData(result);applyBrandTheme(result.restaurant.accentColor||result.restaurant.primaryColor);document.title=`${result.restaurant.name} · Cardápio e atendimento`;}catch(loadError){setError(loadError.message||'Tente novamente em instantes.');}}
  useEffect(()=>{load();},[route.slug]);
  const filtered=useMemo(()=>{
    if(!data)return [];
    const normalized=query.trim().toLocaleLowerCase('pt-BR');
    return data.products.filter(product=>(selectedCategory==='all'||Number(product.category_id)===Number(selectedCategory))&&(!normalized||`${product.name} ${product.description||''}`.toLocaleLowerCase('pt-BR').includes(normalized)));
  },[data,selectedCategory,query]);
  const categories=data?.categories||[],restaurant=data?.restaurant;
  if(error)return <main className="page narrow"><section className="panel landing-error"><p className="eyebrow">CARDÁPIO DA CASA</p><h1>Não foi possível carregar a apresentação.</h1><p className="subtle" role="alert">{error}</p><button className="button primary" onClick={load}>Tentar novamente</button></section></main>;
  if(!data)return <main className="page narrow"><section className="panel loading-card" aria-live="polite">Carregando a apresentação da casa…</section></main>;
  return <main className="restaurant-landing">
    <header className="landing-nav">
      <a className="landing-brand" href="#inicio" aria-label={`${restaurant.name}, início`}>
        {restaurant.logoUrl?<img src={restaurant.logoUrl} alt=""/>:<span className="landing-brand-mark">{restaurant.name.slice(0,1).toUpperCase()}</span>}
        <span>{restaurant.name}</span>
      </a>
      <nav aria-label="Navegação da página"><a href="#cardapio">Cardápio</a><button className="button primary small" onClick={()=>setScannerOpen(true)}>Acessar comanda</button></nav>
    </header>
    <section className="landing-hero" id="inicio">
      <div className="landing-hero-copy"><p className="eyebrow">BEM-VINDO À CASA</p><h1>Mais sabor.<br/><span>Mais tempo à mesa.</span></h1><p>Conheça os sabores da casa e aproveite uma experiência simples, do primeiro pedido ao último prato.</p><div className="landing-hero-actions"><a className="button primary" href="#cardapio">Conhecer o cardápio</a><button className="button ghost" onClick={()=>setScannerOpen(true)}>Abrir minha comanda</button></div><p className="landing-qr-hint">Já está no restaurante? Use o QR Code da mesa ou o cartão entregue pela equipe.</p></div>
      <aside className="landing-hero-card"><span className="landing-hero-card-icon" aria-hidden="true">✦</span><p className="eyebrow">FEITO PARA VOCÊ</p><h2>Da escolha à mesa, com clareza.</h2><p>Confira ingredientes, opções e valores. Depois, acompanhe os pedidos e chame a equipe direto pela sua comanda.</p><div className="landing-steps"><span><b>01</b> Explore</span><span><b>02</b> Peça pelo QR</span><span><b>03</b> Aproveite</span></div></aside>
    </section>
    <section className="landing-menu" id="cardapio">
      <div className="landing-menu-heading"><div><p className="eyebrow">UM PRIMEIRO OLHAR</p><h2>Os sabores da casa.</h2><p>Consulte o cardápio e encontre algo para aproveitar.</p></div><label className="landing-search"><span>Buscar no cardápio</span><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Ex.: temaki, salmão…"/></label></div>
      <div className="landing-category-list" aria-label="Filtrar categorias"><button className={selectedCategory==='all'?'active':''} onClick={()=>setSelectedCategory('all')}>Todos</button>{categories.map(category=><button key={category.id} className={Number(selectedCategory)===Number(category.id)?'active':''} onClick={()=>setSelectedCategory(category.id)}>{category.name}</button>)}</div>
      {filtered.length?<div className="landing-product-grid">{filtered.map(product=>{
        const promotion=data.promotions.find(item=>item.prices?.[product.id]!==undefined);
        const price=promotion?.prices?.[product.id]??product.price_cents;
        return <article className="landing-product" key={product.id}>{product.imageUrl?<img src={product.imageUrl} alt={product.name} loading="lazy"/>:<div className="landing-product-placeholder" aria-hidden="true">{product.kind==='festival'?'F':'✦'}</div>}<div className="landing-product-info"><div className="landing-product-title"><div><p className="eyebrow">{product.kind==='festival'?'FESTIVAL':categories.find(item=>Number(item.id)===Number(product.category_id))?.name||'DA CASA'}</p><h3>{product.name}</h3></div><strong>{product.price_cents?money(price):'Incluso'}{product.kind==='festival'&&<small> / pessoa</small>}</strong></div>{product.description&&<p>{product.description}</p>}{promotion&&price<product.price_cents&&<span className="landing-offer">Oferta disponível</span>}</div></article>;
      })}</div>:<p className="empty">Nenhum item encontrado com esses filtros.</p>}
      <div className="landing-menu-footer"><span>Preços e disponibilidade podem variar. A equipe pode ajudar com ingredientes e opções.</span><button className="button primary" onClick={()=>setScannerOpen(true)}>Já estou na casa · acessar comanda</button></div>
    </section>
    <footer className="landing-footer"><span>{restaurant.name}</span><span>Estamos por perto quando precisar.</span></footer>
    <QrScannerDialog open={scannerOpen} slug={route.slug} onClose={()=>setScannerOpen(false)}/>
  </main>;
}
