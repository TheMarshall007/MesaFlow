import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {money} from '../../../../public/shared/formatting.js';
import {requestJson} from '../../services/api.js';
import {applyBrandTheme} from '../../services/brand/applyBrandTheme.js';
import {visibleFlag} from '../../services/customer/customer-ui.js';
import CustomerMenu from '../../components/customer/CustomerMenu.jsx';
import CustomerTabSummary from '../../components/customer/CustomerTabSummary.jsx';
import CustomerPromotion from '../../components/customer/CustomerPromotion.jsx';
import CustomerServiceWidget from '../../components/customer/CustomerServiceWidget.jsx';
import ProductCard from '../../components/customer/ProductCard.jsx';
import QuantityStepper from '../../components/orders/QuantityStepper.jsx';
import OrderLine from '../../components/orders/OrderLine.jsx';
import ModalOverlay,{ModalCard} from '../../components/ui/ModalOverlay.jsx';
import DialogHeader from '../../components/ui/DialogHeader.jsx';
import DialogTotal from '../../components/ui/DialogTotal.jsx';

const tabPath=(slug,token,suffix='')=>`/api/public/${encodeURIComponent(slug)}/tab/${encodeURIComponent(token)}${suffix}`;
export default function CustomerOrderingPage({route}){
  const [customer,setCustomer]=useState(null),[cart,setCart]=useState(()=>new Map()),[estimate,setEstimate]=useState(null);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[orderError,setOrderError]=useState(''),[sending,setSending]=useState(false),[calling,setCalling]=useState(false);
  const [reviewOpen,setReviewOpen]=useState(false),[tabOpen,setTabOpen]=useState(false),[estimateRetry,setEstimateRetry]=useState(0);
  const estimateVersion=useRef(0),hasLoaded=useRef(false);
  const items=useMemo(()=>[...cart.values()],[cart]),cartCount=items.reduce((n,i)=>n+i.quantity,0);
  const hasPreparation=items.some(item=>(customer?.products.find(p=>p.id===item.product.id)||item.product).requires_prep!==0);
  const loadCustomer=useCallback(async()=>{
    try{const data=await requestJson(tabPath(route.slug,route.token));setCustomer(data);setError('');hasLoaded.current=true;}
    catch(e){if(!hasLoaded.current)setError(e.message);}
  },[route.slug,route.token]);
  useEffect(()=>{
    loadCustomer();
    const stream=new EventSource(tabPath(route.slug,route.token,'/events'));
    stream.addEventListener('orders_changed',loadCustomer);stream.addEventListener('call_changed',loadCustomer);
    stream.addEventListener('open',loadCustomer);
    return ()=>stream.close();
  },[loadCustomer,route.slug,route.token]);
  useEffect(()=>{applyBrandTheme(customer?.restaurant?.primaryColor);},[customer?.restaurant?.primaryColor]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),3500);return ()=>clearTimeout(timer);},[notice]);
  useEffect(()=>{
    const version=++estimateVersion.current;
    if(!customer||!items.length){setEstimate(null);return;}
    setEstimate(null);
    const timer=setTimeout(async()=>{
      try{
        const data=await requestJson(tabPath(route.slug,route.token,'/estimate'),{method:'POST',body:JSON.stringify({items:items.map(i=>({productId:i.product.id,quantity:i.quantity,options:i.options,note:i.note||''}))})});
        if(version===estimateVersion.current)setEstimate(data);
      }catch(e){if(version===estimateVersion.current)setEstimate({error:e.message,totalCents:null,items:[]});}
    },180);
    return ()=>{clearTimeout(timer);estimateVersion.current++;};
  },[customer,items,route.slug,route.token,estimateRetry]);
  function addProduct(product,options,quantity=1,note=''){
    const key=JSON.stringify([product.id,options,note]);
    setCart(current=>{const next=new Map(current),old=next.get(key);next.set(key,{key,product,options,note,quantity:Math.min(30,(old?.quantity||0)+quantity)});return next;});
    setNotice(`${product.name} adicionado ao carrinho.`);
  }
  function updateCart(key,change){
    setCart(current=>{const next=new Map(current),item=next.get(key);if(!item)return current;const updated={...item,...change};updated.quantity=Math.min(30,updated.quantity);if(updated.quantity<=0)next.delete(key);else next.set(key,updated);return next;});
  }
  async function callStaff(message){
    if(calling)throw new Error('Aguarde o envio.');
    setCalling(true);
    try{
      const result=await requestJson(tabPath(route.slug,route.token,'/calls'),{method:'POST',body:JSON.stringify({message:message||'Cliente solicitou atendimento'})});
      setCustomer(current=>({...current,call:{...result,message}}));await loadCustomer();
    }finally{setCalling(false);}
  }
  async function sendOrder(event){
    event.preventDefault();if(!items.length||sending||!estimate||estimate.error)return;
    setSending(true);setOrderError('');
    try{
      const result=await requestJson(tabPath(route.slug,route.token,'/orders'),{method:'POST',body:JSON.stringify({items:items.map(i=>({productId:i.product.id,quantity:i.quantity,options:i.options,note:i.note||''}))})});
      setCustomer(result);setCart(new Map());setEstimate(null);setReviewOpen(false);setNotice(hasPreparation?'Pedido enviado à cozinha.':'Itens registrados na comanda.');
    }catch(e){setOrderError(e.message);}finally{setSending(false);}
  }
  if(error)return <main className="page narrow"><p role="alert">{error}</p><button onClick={loadCustomer}>Tentar novamente</button></main>;
  if(!customer)return <main className="page narrow"><p role="status">Carregando cardápio…</p></main>;
  const {restaurant,tab,qr}=customer;
  const showMenu=visibleFlag(qr?.show_menu),showPrice=visibleFlag(qr?.show_prices),showTotal=visibleFlag(qr?.show_total);
  const canOrder=visibleFlag(qr?.allow_orders),canCall=visibleFlag(qr?.allow_calls);
  const featured=showMenu?customer.products[0]:null;
  const discountFor=p=>customer.promotions.find(x=>x.kind==='discount'&&x.productIds?.includes(p.id));
  return <div className="customer-experience">
    <header className="customer-menu-header"><div className="customer-shell header-inner">
      <div className="customer-brand">{restaurant.logoUrl?<img src={restaurant.logoUrl} alt=""/>:<span className="customer-mark">M</span>}{restaurant.name}</div>
      <div className="customer-header-actions"><span className="customer-table-label">Mesa {tab.tableNumber} · Comanda {tab.code}</span><button className="button ghost" onClick={()=>setTabOpen(true)}>Minha comanda</button></div>
    </div></header>
    <main className="customer-shell customer-menu-main">
      <section className="customer-intro"><p className="eyebrow">{restaurant.name} · Cardápio</p><h1>Sabores da casa.</h1><p>Escolha seus pratos e envie o pedido para a cozinha.</p></section>
      {showMenu&&customer.promotions.map(p=><CustomerPromotion key={p.id} promotion={p} products={customer.products} guests={tab.festivalGuests} showPrice={showPrice}/>)}
      {featured&&<ProductCard product={featured} promotion={discountFor(featured)} onAdd={addProduct} canOrder={canOrder} featured/>}
      {showMenu&&<><nav className="customer-categories" aria-label="Categorias do cardápio">
        {customer.categories.map(c=><a key={c.id} href={`#cat-${c.id}`}>{c.name}</a>)}
      </nav><CustomerMenu customer={customer} discountFor={discountFor} addProduct={addProduct} canOrder={canOrder}/></>}
      <p className="footer-note">Pedidos vinculados à comanda {tab.code}.</p>
    </main>
    {notice&&<div className="customer-notice" role="status">{notice}</div>}
    {canCall&&<CustomerServiceWidget call={customer.call} onCall={callStaff} busy={calling} cartVisible={canOrder&&items.length>0}/>}
    {canOrder&&items.length>0&&<div className="customer-cart-bar"><div><strong>{cartCount} item(ns) no carrinho</strong><span className="cart-review-hint">Revise antes de confirmar</span>
      {showTotal&&<small>{estimate?.error?'Não foi possível calcular':estimate?`Total estimado ${money(estimate.totalCents)}`:'Calculando…'}</small>}</div>
      <button className="button primary" onClick={()=>setReviewOpen(true)}>Ver pedido</button></div>}
    {tabOpen&&<CustomerTabSummary customer={customer} tab={tab} onClose={()=>setTabOpen(false)}/>}
    {reviewOpen&&<ModalOverlay onDismiss={()=>{if(!sending)setReviewOpen(false);}}><ModalCard as="form" className="dialog-card customer-dialog customer-order-dialog" aria-labelledby="review-title" onSubmit={sendOrder}>
      <DialogHeader id="review-title" title="Seu pedido" eyebrow={`Comanda ${tab.code} · Revisão`} onClose={()=>setReviewOpen(false)} disabled={sending}/>
      <p className="subtle">Confira suas escolhas antes de confirmar.</p>
      <div className="cart-items">{items.map((item,index)=>{const line=estimate?.items?.[index];return <OrderLine className="cart-item review-line" key={item.key}>
        {item.product.imageUrl&&<img className="review-product-image" src={item.product.imageUrl} alt=""/>}<div className="review-line-details">
        <div className="review-line-heading"><strong className="review-product-name">{item.product.name}</strong>
          {showPrice&&<strong className="review-line-price">{line?money(line.lineTotalCents):'Calculando…'}</strong>}</div>
        <small>{item.options.map(o=>`${o.group}: ${o.value}`).join(' · ')||'Sem opções'}</small>
        {!!line?.freeQuantity&&<small className="dish-benefit">{line.freeQuantity} como cortesia · {line.promotionName||'Promoção da casa'}</small>}
        <input className="note-input" aria-label={`Observação para ${item.product.name}`} maxLength={240} value={item.note} onChange={e=>updateCart(item.key,{note:e.target.value})} placeholder="Observação opcional"/>
        <div className="review-line-controls"><span>Quantidade</span>
          <QuantityStepper quantity={item.quantity} onDecrease={()=>updateCart(item.key,{quantity:item.quantity-1})} onIncrease={()=>updateCart(item.key,{quantity:item.quantity+1})}/>
          <button type="button" className="link-button" onClick={()=>updateCart(item.key,{quantity:0})}>Remover</button>
        </div>
      </div></OrderLine>;})}</div>
      <div data-modal-footer="true">{showTotal&&<DialogTotal label="Total estimado" value={estimate&&!estimate.error?money(estimate.totalCents):estimate?.error?'Indisponível':'Calculando…'}/>}
      {estimate?.error&&<><p role="alert" className="error-message">{estimate.error}</p><button type="button" className="button ghost" onClick={()=>setEstimateRetry(v=>v+1)}>Tentar novamente</button></>}
      {orderError&&<p role="alert" className="error-message">{orderError}</p>}
      <button type="submit" className="button primary full" disabled={sending||!items.length||!estimate||Boolean(estimate?.error)}>{sending?'Enviando…':hasPreparation?'Enviar pedido à cozinha':'Registrar na comanda'}</button></div>
    </ModalCard></ModalOverlay>}
  </div>;
}
