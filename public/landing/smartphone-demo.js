import {renderProductCard} from '../components/product-card.js';

const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const formatMoney=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format((Number(cents)||0)/100);

function renderMenu(host,{restaurant,categories,products}){
  const festivalItems=products.some(product=>product.kind==='festival');
  host.innerHTML=`<header class="demo-menu-header"><span class="demo-menu-logo">${restaurant.logoUrl?`<img src="${escapeHtml(restaurant.logoUrl)}" alt="">`:'MF'}</span><div><strong>${escapeHtml(restaurant.name)}</strong><small>Cardápio da casa</small></div><span class="demo-menu-status">CONSULTA</span></header><nav class="demo-category-nav" aria-label="Categorias do cardápio"></nav><div class="demo-menu-content"><div class="demo-menu-heading"><p class="eyebrow">FEITO NA CASA</p><h3 data-demo-category-title>Cardápio</h3><p>Conheça os sabores da casa com calma.</p></div>${festivalItems?'<p class="demo-festival-note">Itens do festival identificados no cardápio</p>':''}<div class="product-grid demo-product-list" data-demo-product-list></div><section class="demo-product-detail" data-demo-detail hidden aria-live="polite"></section><p class="demo-readonly-note">Demonstração somente para consulta · nenhum pedido é enviado</p></div>`;
  const nav=host.querySelector('.demo-category-nav'),list=host.querySelector('[data-demo-product-list]'),detail=host.querySelector('[data-demo-detail]'),heading=host.querySelector('[data-demo-category-title]');
  const categoryById=new Map(categories.map(category=>[Number(category.id),category])),available=[{id:'all',name:'Destaques'},...categories.map(category=>({id:Number(category.id),name:category.name}))];let active='all';
  function render(){
    nav.innerHTML=available.map(category=>`<button type="button" data-demo-category="${category.id}" class="${String(category.id)===String(active)?'is-active':''}" aria-pressed="${String(category.id)===String(active)}">${escapeHtml(category.name)}</button>`).join('');
    heading.textContent=available.find(category=>String(category.id)===String(active))?.name||'Cardápio';
    const visible=active==='all'?products:products.filter(product=>Number(product.category_id)===Number(active));
    list.innerHTML=visible.map(product=>renderProductCard(product,{className:'demo-product-card',subtext:product.kind==='festival'?'Por pessoa':categoryById.get(Number(product.category_id))?.name||'Especialidade da casa',actionHtml:`<button class="button ghost small" type="button" data-demo-product="${escapeHtml(product.id)}">Detalhes</button>`})).join('')||'<p class="demo-menu-empty">Não há itens nesta categoria no momento.</p>';
    detail.hidden=true;detail.innerHTML='';
    nav.querySelectorAll('[data-demo-category]').forEach(button=>button.onclick=()=>{active=button.dataset.demoCategory;render();});
    list.querySelectorAll('[data-demo-product]').forEach(button=>button.onclick=()=>{
      const product=visible.find(item=>String(item.id)===button.dataset.demoProduct);if(!product)return;
      detail.innerHTML=`<button class="demo-detail-back" type="button">← Voltar ao cardápio</button>${product.imageUrl?`<img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}">`:''}<p class="eyebrow">${escapeHtml(categoryById.get(Number(product.category_id))?.name||'ESPECIALIDADE')}</p><h4>${escapeHtml(product.name)}</h4><p>${escapeHtml(product.description)}</p><strong>${formatMoney(product.price_cents)}</strong><small>Esta é uma demonstração de consulta. Acesse sua comanda pelo QR Code para fazer pedidos.</small>`;
      detail.hidden=false;detail.querySelector('.demo-detail-back').onclick=()=>{detail.hidden=true;};
    });
  }
  render();return {destroy(){host.replaceChildren();}};
}

export function mountReadOnlyMenu(host,options){return renderMenu(host,options);}
export function mountSmartphoneFrame(host){
  host.innerHTML='<div class="demo-phone" aria-label="Demonstração interativa do cardápio"><div class="demo-phone-hardware"><span class="demo-phone-speaker"></span><span class="demo-phone-camera"></span></div><div class="demo-phone-screen" data-demo-screen></div></div>';
  return {screen:host.querySelector('[data-demo-screen]'),destroy(){host.replaceChildren();}};
}
export function mountSmartphoneDemo(host,options){const phone=mountSmartphoneFrame(host),menu=renderMenu(phone.screen,options);return {destroy(){menu.destroy();phone.destroy();}};}

function sampleProduct(products){return products.find(product=>product.kind!=='festival'&&/temaki/i.test(product.name))||products.find(product=>product.kind!=='festival'&&/bebida|chá|suco|água|refrigerante/i.test(product.name))||products.find(product=>product.kind!=='festival')||products[0];}
function renderOrderPreview(host,{restaurant,products,categories}){
  const product=sampleProduct(products);if(!product){host.innerHTML='<p class="demo-menu-empty">O cardápio não tem itens disponíveis para demonstrar.</p>';return {destroy(){host.replaceChildren();}};}
  const category=categories.find(item=>Number(item.id)===Number(product.category_id));
  host.innerHTML=`<header class="demo-menu-header"><span class="demo-menu-logo">${restaurant.logoUrl?`<img src="${escapeHtml(restaurant.logoUrl)}" alt="">`:'MF'}</span><div><strong>${escapeHtml(restaurant.name)}</strong><small>Pedido na comanda</small></div><span class="demo-menu-status">PRÉVIA</span></header><div class="demo-preview-content"><p class="eyebrow">ESCOLHA UM ITEM</p>${renderProductCard(product,{className:'demo-product-card',subtext:category?.name||'Da casa',actionHtml:'<button class="button ghost small" type="button" data-demo-select>Selecionar item</button>'})}<div class="demo-preview-summary"><div><span>Resumo do pedido</span><strong>${escapeHtml(product.name)}</strong></div><div><span>Quantidade</span><strong>1 unidade</strong></div><div><span>Total estimado</span><strong>${formatMoney(product.price_cents)}</strong></div></div><button class="button primary full" type="button" data-demo-confirm disabled>Confirmar exemplo</button><p class="demo-readonly-note" data-demo-result aria-live="polite">Simulação local · nada será enviado à cozinha ou à comanda.</p></div>`;
  host.querySelector('[data-demo-select]').addEventListener('click',event=>{event.currentTarget.textContent='Item selecionado';event.currentTarget.disabled=true;host.querySelector('[data-demo-confirm]').disabled=false;host.querySelector('[data-demo-result]').textContent='Item selecionado nesta prévia local.';});
  host.querySelector('[data-demo-confirm]').addEventListener('click',event=>{event.currentTarget.textContent='Pedido de exemplo confirmado';event.currentTarget.disabled=true;host.querySelector('[data-demo-result]').textContent='Prévia confirmada localmente. Nenhum pedido real foi enviado.';});
  return {destroy(){host.replaceChildren();}};
}
function renderTrackingPreview(host,{restaurant,products}){
  const product=sampleProduct(products);if(!product){host.innerHTML='<p class="demo-menu-empty">O cardápio não tem itens disponíveis para demonstrar.</p>';return {destroy(){host.replaceChildren();}};}
  const price=formatMoney(product.price_cents);
  host.innerHTML=`<header class="demo-menu-header"><span class="demo-menu-logo">${restaurant.logoUrl?`<img src="${escapeHtml(restaurant.logoUrl)}" alt="">`:'MF'}</span><div><strong>${escapeHtml(restaurant.name)}</strong><small>Minha comanda</small></div><span class="demo-menu-status">EXEMPLO</span></header><div class="demo-preview-content"><p class="eyebrow">PEDIDOS REALIZADOS</p><article class="row demo-order-row"><div class="row-main"><div class="row-title">Pedido de exemplo <span class="status preparing">Em preparo</span></div><div class="row-sub">1× ${escapeHtml(product.name)}</div></div><strong>${price}</strong></article><div class="demo-preview-summary"><div><span>Itens consumidos</span><strong>${escapeHtml(product.name)}</strong></div><div><span>Valor individual</span><strong>${price}</strong></div><div class="cart-total"><span>Total estimado da comanda</span><strong>${price}</strong></div></div><p class="demo-readonly-note">Estado ilustrativo · não representa pedido, cliente ou comanda reais.</p></div>`;
  return {destroy(){host.replaceChildren();}};
}
export function mountLandingDemo(host,options,mode){if(mode==='order')return renderOrderPreview(host,options);if(mode==='tracking')return renderTrackingPreview(host,options);return mountSmartphoneDemo(host,options);}
