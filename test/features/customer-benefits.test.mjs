import test from 'node:test';
import assert from 'node:assert/strict';
import {itemBenefit,summarizeBenefits} from '../../client/src/services/customer/customer-benefits.js';

test('agrupa festival e desconto comum usando referências explícitas',()=>{
  const festival={quantity:7,unitPriceCents:3290,promoFreeQuantity:4,promotionId:1,promotionName:'Festival'};
  const tea={quantity:2,unitPriceCents:790,originalUnitPriceCents:990,priceReferenceSource:'recorded',promotionId:2,promotionName:'Chá do dia'};
  assert.deepEqual(itemBenefit(festival),{charged:9870,savings:13160,reference:23030,units:4,catalogReference:false});
  assert.equal(itemBenefit(tea).savings,400);
  const groups=summarizeBenefits([{items:[festival,tea]},{items:[{...tea,quantity:1,priceReferenceSource:'catalog'}]}]);
  assert.equal(groups.length,2);assert.equal(groups[1].savings,600);assert.equal(groups[1].catalogReference,true);
  assert.equal(itemBenefit({quantity:1,unitPriceCents:3290,promoDiscountQuantity:1,promoDiscountPriceCents:1000}).savings,2290);
});
