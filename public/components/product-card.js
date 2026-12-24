const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function renderProductCard(product,{priceHtml,subtext='',actionHtml='',optionsHtml='',className='',imageLoading='lazy'}={}){
  const price=priceHtml??new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format((Number(product.price_cents)||0)/100);
  return `<article class="product-card ${className}" data-product-card="${escapeHtml(product.id)}">${product.imageUrl?`<img class="product-photo" src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" loading="${imageLoading}">`:''}<div class="product-top"><div><h3>${escapeHtml(product.name)}</h3><p>${escapeHtml(product.description)}</p></div><span class="price">${price}</span></div>${optionsHtml}<div class="product-bottom"><span class="subtle">${escapeHtml(subtext)}</span>${actionHtml}</div></article>`;
}
