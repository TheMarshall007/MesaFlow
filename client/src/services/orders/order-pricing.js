// Prices are expressed in cents. API responses use both staff and database shapes.
export function pricedItemTotal(item){
  const discounted=Number(item.promoDiscountQuantity||0),free=Number(item.promoFreeQuantity||0),unit=Number(item.unitPriceCents||0);
  return Math.max(0,Number(item.quantity)-free-discounted)*unit+discounted*Number(item.promoDiscountPriceCents??unit);
}
export function tabItemTotal(item){
  const total=item.line_total_cents??item.subtotal_cents;
  if(total!=null)return Number(total);
  return pricedItemTotal({
    quantity:item.quantity,
    unitPriceCents:item.unitPriceCents??item.unit_price_cents,
    promoFreeQuantity:item.promoFreeQuantity??item.promo_free_quantity,
    promoDiscountQuantity:item.promoDiscountQuantity??item.promo_discount_quantity,
    promoDiscountPriceCents:item.promoDiscountPriceCents??item.promo_discount_price_cents
  });
}
export function orderItemsTotal(items,priceItem=pricedItemTotal){return items.reduce((total,item)=>total+priceItem(item),0);}
