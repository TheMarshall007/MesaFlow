import {pricedItemTotal} from '../orders/order-pricing.js';

export function itemBenefit(item){
  const unit=Number(item.unitPriceCents||0),quantity=Number(item.quantity||0);
  const free=Number(item.promoFreeQuantity||0),special=Number(item.promoDiscountQuantity||0);
  const reference=Number(item.originalUnitPriceCents??unit);
  const festival=free*unit+special*Math.max(0,unit-Number(item.promoDiscountPriceCents??unit));
  const regular=item.promotionName&&!free&&!special?quantity*Math.max(0,reference-unit):0;
  const savings=festival+regular;
  return {charged:pricedItemTotal(item),savings,reference:pricedItemTotal(item)+savings,
    units:free+special||(regular?quantity:0),catalogReference:regular>0&&item.priceReferenceSource==='catalog'};
}

export function summarizeBenefits(orders){
  const groups=new Map();
  for(const order of orders)for(const item of order.items){
    const benefit=itemBenefit(item);
    if(!item.promotionName||!benefit.savings)continue;
    const key=item.promotionId??item.promotionName;
    const group=groups.get(key)||{key,name:item.promotionName,savings:0,units:0,catalogReference:false};
    group.savings+=benefit.savings;group.units+=benefit.units;group.catalogReference||=benefit.catalogReference;
    groups.set(key,group);
  }
  return [...groups.values()];
}
