import test from 'node:test';
import assert from 'node:assert/strict';
import {tabItemTotal,pricedItemTotal} from '../../client/src/services/orders/order-pricing.js';

test('totais de comanda usam preços do contrato da API',()=>{
  const cases=[
    [{quantity:3,unitPriceCents:1500},4500],
    [{quantity:3,unitPriceCents:1500,promoDiscountQuantity:2,promoDiscountPriceCents:1000},3500],
    [{quantity:3,unitPriceCents:1500,promoFreeQuantity:1,promoDiscountQuantity:1,promoDiscountPriceCents:1000},2500],
    [{quantity:2,unitPriceCents:1500,promoDiscountQuantity:2,promoDiscountPriceCents:0},0]
  ];
  for(const [item,expected] of cases){
    assert.equal(tabItemTotal(item),expected);
    assert.equal(tabItemTotal(item),pricedItemTotal(item));
  }
});

test('mantém compatibilidade com valores e campos de banco',()=>{
  assert.equal(tabItemTotal({quantity:2,unit_price_cents:1200}),2400);
  assert.equal(tabItemTotal({quantity:2,unit_price_cents:1200,promo_free_quantity:1}),1200);
  assert.equal(tabItemTotal({line_total_cents:0,quantity:2,unit_price_cents:1200}),0);
  assert.equal(tabItemTotal({subtotal_cents:900}),900);
});
