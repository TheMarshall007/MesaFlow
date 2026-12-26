import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {money} from '../../../../public/shared/formatting.js';
import {requestJson} from '../../services/api.js';
import {applyBrandTheme} from '../../services/brand/applyBrandTheme.js';
import ProductCard from '../../components/customer/ProductCard.jsx';

const tabPath=(slug,token,suffix='')=>`/api/public/${encodeURIComponent(slug)}/tab/${encodeURIComponent(token)}${suffix}`;
const orderStatusLabels={new:'Novo',preparing:'Preparando',ready:'Pronto',served:'Entregue',cancelled:'Cancelado'};

function itemTotal(item){
  const regular=Math.max(0,Number(item.quantity)-Number(item.promoFreeQuantity||0)-Number(item.promoDiscountQuantity||0))*Number(item.unitPriceCents||0);
  const discounted=Number(item.promoDiscountQuantity||0)*Number(item.promoDiscountPriceCents??item.unitPriceCents??0);
  return regular+discounted;
}

function formatPromotionItem(item){
  if(item.promoFreeQuantity)return `${item.promoFreeQuantity} de ${item.quantity} grátis${item.promotionName?` · ${item.promotionName}`:''}`;
  if(item.promoDiscountQuantity)return `${item.promoDiscountQuantity} de ${item.quantity} com preço especial${item.promotionName?` · ${item.promotionName}`:''}`;
  return item.promotionName?`Promoção: ${item.promotionName}`:'';
}

export default function CustomerOrderingPage({route}){
  const [customer,setCustomer]=useState(null),[cart,setCart]=useState(()=>new Map()),[estimate,setEstimate]=useState(null);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[orderError,setOrderError]=useState(''),[sending,setSending]=useState(false),[calling,setCalling]=useState(false),[reviewOpen,setReviewOpen]=useState(false),[estimateRetry,setEstimateRetry]=useState(0);
  const dialog=useRef(null),estimateVersion=useRef(0),hasLoaded=useRef(false);
  const items=useMemo(()=>[...cart.values()],[cart]);
  const cartCount=items.reduce((sum,item)=>sum+item.quantity,0);
  const loadCustomer=useCallback(async()=>{
    try{const data=await requestJson(tabPath(route.slug,route.token));setCustomer(data);setError('');hasLoaded.current=true;}
    catch(loadError){if(!hasLoaded.current)setError(loadError.message);}
  },[route.slug,route.token]);

  useEffect(()=>{
    loadCustomer();
    const stream=new EventSource(tabPath(route.slug,route.token,'/events'));
    stream.addEventListener('orders_changed',loadCustomer);
    stream.addEventListener('call_changed',loadCustomer);
    return ()=>stream.close();
  },[loadCustomer,route.slug,route.token]);

  useEffect(()=>{
    applyBrandTheme(customer?.restaurant?.primaryColor);
  },[customer?.restaurant?.primaryColor]);

  useEffect(()=>{
    const node=dialog.current;
    if(!node)return;
    if(reviewOpen&&!node.open)node.showModal();
    if(!reviewOpen&&node.open)node.close();
  },[reviewOpen]);

  useEffect(()=>{
    if(!customer||!items.length){setEstimate(null);return;}
    const version=++estimateVersion.current;
    const timer=setTimeout(async()=>{
      try{
        const data=await requestJson(tabPath(route.slug,route.token,'/estimate'),{
          method:'POST',body:JSON.stringify({items:items.map(item=>({productId:item.product.id,quantity:item.quantity,options:item.options,note:item.note||''}))})
        });
        if(version===estimateVersion.current)setEstimate(data);
      }catch(estimateError){
        if(version===estimateVersion.current){setEstimate({error:estimateError.message,totalCents:null,items:[]});}
      }
    },180);
    return ()=>clearTimeout(timer);
  },[customer,items,route.slug,route.token,estimateRetry]);

  function addProduct(product,options){
    const key=`${product.id}:${JSON.stringify(options)}`;
    setCart(current=>{const next=new Map(current),existing=next.get(key);next.set(key,{key,product,options,quantity:(existing?.quantity||0)+1,note:existing?.note||''});return next;});
    setNotice(`${product.name} adicionado à comanda`);
  }

  function updateCart(key,change){
    setCart(current=>{const next=new Map(current),item=next.get(key);if(!item)return next;const updated={...item,...change};if(updated.quantity<=0)next.delete(key);else next.set(key,updated);return next;});
  }

  async function callStaff(){
    if(calling||customer.call)return;
    setCalling(true);setNotice('Enviando chamado…');
    try{const result=await requestJson(tabPath(route.slug,route.token,'/calls'),{method:'POST',body:JSON.stringify({message:'Cliente solicitou atendimento'})});setCustomer(current=>({...current,call:{id:result.id,status:result.status||'open'}}));setNotice('A equipe já recebeu seu chamado.');}
    catch(callError){setNotice(callError.message);}
    finally{setCalling(false);}
  }

  async function sendOrder(event){
    event.preventDefault();if(!items.length||sending)return;
    setSending(true);setOrderError('');
    try{
      const result=await requestJson(tabPath(route.slug,route.token,'/orders'),{method:'POST',body:JSON.stringify({items:items.map(item=>({productId:item.product.id,quantity:item.quantity,options:item.options,note:item.note||''}))})});
      setCustomer(result);setCart(new Map());setEstimate(null);setReviewOpen(false);setNotice('Pedido enviado à cozinha.');
    }catch(sendError){setOrderError(sendError.message);}
    finally{setSending(false);}
  }

  if(error)return <main className="page narrow"><div className="empty" role="alert">{error}<p><a className="qr-link" href="/">Voltar ao início</a></p></div></main>;
  if(!customer)return <main className="page narrow"><section className="panel loading-card">Carregando cardápio…</section></main>;

  const {restaurant,tab}=customer;
  const activePromotion=customer.promotions.find(promotion=>promotion.active);
  const discountFor=product=>customer.promotions.find(promotion=>promotion.kind==='discount'&&promotion.productIds.includes(product.id));
  const orderTotal=customer.orders.reduce((sum,order)=>sum+order.items.reduce((subtotal,item)=>subtotal+itemTotal(item),0),0);

  return <>
    <header className="topbar">
      <a className="wordmark" href={`/r/${encodeURIComponent(route.slug)}`} aria-label={`${restaurant.name}, início`}>
        {restaurant.logoUrl?<img src={restaurant.logoUrl} alt={restaurant.name} className="customer-brand-logo"/>:<><span className="mark">M</span><span>{restaurant.name}</span></>}
      </a>
      <div className="top-meta"><span className="live-dot"/><span>Comanda {tab.code}</span></div>
    </header>
    <main className="page narrow">
      <section className="hero"><div><p className="eyebrow">{restaurant.name} · {tab.area}</p><h1>Uma noite<br/>com bom gosto.</h1><p>Mesa {tab.tableNumber} · {tab.label||tab.code}</p></div><span className="badge">Comanda {tab.code}</span></section>
      {activePromotion&&<section className="promo-banner" id="featured-promo"><div className="promo-copy"><span className="promo-icon">✦</span><div><strong>{activePromotion.name}</strong><p>Hoje, {activePromotion.start_time}–{activePromotion.end_time}</p></div></div><button className="link-button" onClick={()=>document.getElementById('promo-section')?.scrollIntoView({behavior:'smooth'})}>Conferir →</button></section>}
      <p className="image-disclaimer">Fotos ilustrativas do protótipo. O restaurante pode substituí-las por imagens próprias.</p>
      <nav className="menu-cats" aria-label="Categorias do cardápio">{customer.categories.map(category=><button key={category.id} onClick={()=>document.getElementById(`cat-${category.id}`)?.scrollIntoView({behavior:'smooth'})}>{category.name}</button>)}<button onClick={()=>document.getElementById('my-tab')?.scrollIntoView({behavior:'smooth'})}>Minha comanda</button></nav>
      {customer.categories.map(category=>{
        const products=customer.products.filter(product=>product.category_id===category.id);
        if(!products.length)return null;
        return <section className="menu-section" id={`cat-${category.id}`} key={category.id}><div className="section-heading"><h2>{category.name}</h2><span>{products.length} opções</span></div><div className="product-grid">{products.map(product=><ProductCard key={product.id} product={product} promotion={discountFor(product)} onAdd={addProduct}/>)}</div></section>;
      })}
      {customer.promotions.length>0&&<section className="menu-section" id="promo-section"><div className="section-heading"><h2>Promoções da casa</h2><span>Para aproveitar hoje</span></div><div className="rows">{customer.promotions.map(promotion=><article className="row" key={promotion.id}><div className="row-main"><div className="row-title">{promotion.name}</div><div className="row-sub">{promotion.kind==='festival_benefit'?`${promotion.benefit_per_guest} benefício(s) por participante do festival`:'Preço especial em produtos selecionados'} · {promotion.start_time}–{promotion.end_time}</div></div><span className={`status ${promotion.active?'ready':'closed'}`}>{promotion.active?'Ativa':'Pausada'}</span></article>)}</div></section>}
      <section className="menu-section" id="my-tab"><div className="section-heading"><h2>Sua comanda</h2><span>Atualizada ao vivo</span></div>
        {!customer.orders.length?<div className="empty">Ainda não há pedidos nesta comanda. Escolha algo do cardápio para começar.</div>:<><div className="rows">{customer.orders.map(order=><article className="row" key={order.id}><div className="row-main"><div className="row-title">Pedido #{order.id} <span className={`status ${order.status}`}>{orderStatusLabels[order.status]||order.status}</span></div><div className="row-sub">{order.items.map(item=><span key={item.id}>{item.quantity}× {item.name}{formatPromotionItem(item)?` · ${formatPromotionItem(item)}`:''}</span>)}</div></div><strong>{money(order.items.reduce((sum,item)=>sum+itemTotal(item),0))}</strong></article>)}</div><div className="panel customer-total-panel"><div className="row-title">Festival registrado: {tab.festivalGuests} participante(s)</div><p className="subtle">O valor dos pedidos é estimado; pagamentos são feitos com a equipe do restaurante.</p><div className="cart-total"><span>Total estimado</span><span>{money(orderTotal)}</span></div></div></>}
      </section>
      {customer.qr?.allow_calls&&<><button className="call-button" onClick={callStaff} disabled={calling||Boolean(customer.call)} aria-live="polite"><span className="call-indicator" aria-hidden="true">◉</span><span>{customer.call?'Chamado enviado':calling?'Enviando chamado…':'Chamar um atendente'}</span></button>{notice&&<p className="call-state" role="status">{notice}</p>}</>}
      <p className="footer-note">Seus pedidos ficam vinculados somente à comanda {tab.code}.</p>
    </main>
    {items.length>0&&customer.qr?.allow_orders&&<div className="cart-bar"><div><strong>{cartCount} {cartCount===1?'item':'itens'} no pedido</strong><span>{estimate?.error?'Não foi possível calcular':!estimate?'Calculando…':`Total estimado ${money(estimate.totalCents)}`}</span></div><button className="button primary" onClick={()=>setReviewOpen(true)}>Revisar e enviar</button></div>}
    <dialog className="dialog customer-order-dialog" ref={dialog} onCancel={()=>setReviewOpen(false)} onClose={()=>setReviewOpen(false)}>
      <form method="dialog" className="dialog-card" onSubmit={sendOrder}><button type="button" className="dialog-close" onClick={()=>setReviewOpen(false)} aria-label="Fechar revisão">×</button><p className="eyebrow">COMANDA {tab.code}</p><h2>Revise seu pedido</h2>
        <div className="cart-items">{items.map((item,index)=>{const line=estimate?.items?.[index];return <div className="cart-item" key={item.key}><div><strong>{item.product.name}</strong><small>{item.options.map(option=>`${option.group}: ${option.value}`).join(' · ')||'Sem opções'}</small>{line?.freeQuantity>0&&<small className="promotion-reason">{line.freeQuantity} {line.freeQuantity===1?'unidade como cortesia':'unidades como cortesia'} · {line.promotionName||'Promoção da casa'}</small>}<div className="qty"><button type="button" aria-label="Diminuir quantidade" onClick={()=>updateCart(item.key,{quantity:item.quantity-1})}>−</button><span>{item.quantity}</span><button type="button" aria-label="Aumentar quantidade" onClick={()=>updateCart(item.key,{quantity:item.quantity+1})}>+</button><button type="button" className="link-button" onClick={()=>updateCart(item.key,{quantity:0})}>Remover</button></div><input className="note-input" value={item.note} onChange={event=>updateCart(item.key,{note:event.target.value})} placeholder="Observação para a cozinha (opcional)"/></div><strong>{line?money(line.lineTotalCents):'Calculando…'}</strong></div>;})}</div>
        <div className="cart-total"><span>Total estimado</span><span>{estimate&&!estimate.error?money(estimate.totalCents):estimate?.error?'Não foi possível calcular':'Calculando…'}</span></div>
        {estimate?.error&&<><p className="hint cart-error" role="alert">{estimate.error} Tente novamente.</p><button type="button" className="button ghost full" onClick={()=>setEstimateRetry(value=>value+1)}>Tentar calcular novamente</button></>}
        {orderError&&<p className="hint cart-error" role="alert">{orderError}</p>}
        <button type="submit" className="button primary full" disabled={sending||!items.length||Boolean(estimate?.error)}>{sending?'Enviando…':'Enviar pedido à cozinha'}</button><p className="hint">O pedido vai diretamente para o preparo.</p>
      </form>
    </dialog>
  </>;
}
