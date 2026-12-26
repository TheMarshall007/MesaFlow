import test from 'node:test';
import assert from 'node:assert/strict';
import {getKitchenLaneEntries,kitchenGroupingSummary} from '../../client/src/services/kitchen/order-groups.js';
import {elapsedFromServerAnchor,formatKitchenElapsed} from '../../public/features/kitchen/timer.js';

const item=(id,productId,options=[])=>({id,productId,name:'Temaki salmão',quantity:1,options});
const order=(id,status,updated_at,items)=>({id,status,updated_at,items});

test('React kitchen groups only eligible matching items in the same status',()=>{
  const orders=[
    order(1,'new','2026-12-25 12:00:00',[item(11,7,[{group:'Arroz',value:'Normal'}])]),
    order(2,'new','2026-12-25 12:01:00',[item(21,7,[{group:'Arroz',value:'Normal'}])]),
    order(3,'preparing','2026-12-25 12:02:00',[item(31,7,[{group:'Arroz',value:'Normal'}])])
  ];
  const entries=getKitchenLaneEntries(orders,{enabled:true,eligibleProductIds:[7]});
  assert.equal(entries.length,2);
  const batch=entries.find(entry=>entry.kind==='batch');
  const individual=entries.find(entry=>entry.kind==='order');
  assert.equal(batch.batch.quantity,2);
  assert.equal(batch.batch.status,'new');
  assert.equal(individual.order.id,3);
});

test('React kitchen shows independent items when grouping is off and can sort oldest first',()=>{
  const orders=[
    order(1,'new','2026-12-25 12:03:00',[item(11,7)]),
    order(2,'new','2026-12-25 12:01:00',[item(21,7)])
  ];
  const entries=getKitchenLaneEntries(orders,{enabled:false,eligibleProductIds:[7]},true);
  assert.deepEqual(entries.map(entry=>entry.order.id),[2,1]);
  assert.deepEqual(kitchenGroupingSummary(orders,[7]),{batchCount:1,unitCount:2});
});

test('React kitchen elapsed timers follow the server clock anchor',()=>{
  const elapsed=elapsedFromServerAnchor({startedAt:'2026-12-25 12:00:00',serverTimeMs:Date.parse('2026-12-25T12:02:00Z'),anchorPerformanceMs:1000,nowPerformanceMs:1600});
  assert.equal(formatKitchenElapsed(elapsed),'02:00');
  assert.equal(elapsedFromServerAnchor({startedAt:'invalid',serverTimeMs:1000,anchorPerformanceMs:0,nowPerformanceMs:1}),null);
});
