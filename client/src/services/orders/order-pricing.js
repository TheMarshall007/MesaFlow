// Prices are expressed in cents. API responses use both staff and database shapes.
export function pricedItemTotal(item){
  const discounted=Number(item.promoDiscountQuantity||0),free=Number(item.promoFreeQuantity||0),unit=Number(item.unitPriceCents||0);
  return Math.max(0,Number(item.quantity)-free-discounted)*unit+discounted*Number(item.promoDiscountPriceCents??unit);
}
export function tabItemTotal(item){
  return Number(item.line_total_cents??item.subtotal_cents??Number(item.unit_price_cents||0)*Number(item.quantity||0));
}
export function orderItemsTotal(items,priceItem=pricedItemTotal){return items.reduce((total,item)=>total+priceItem(item),0);}
