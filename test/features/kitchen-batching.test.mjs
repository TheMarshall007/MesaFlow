import test from 'node:test';
import assert from 'node:assert/strict';
import {buildKitchenBatches,kitchenPriorityTimestamp} from '../../public/features/kitchen/batching.js';

test('creates batches only for eligible products with matching options and state',()=>{
  const orders=[
    {id:1,status:'new',items:[{id:10,productId:7,name:'Temaki',quantity:2,options:[{group:'Molho',value:'Picante'}]},{id:11,productId:8,name:'Sashimi',quantity:1,options:[]}]},
    {id:2,status:'new',items:[{id:20,productId:7,name:'Temaki',quantity:1,options:[{group:'Molho',value:'Picante'}]},{id:21,productId:7,name:'Temaki',quantity:1,options:[{group:'Molho',value:'Clássico'}]}]},
    {id:3,status:'preparing',items:[{id:30,productId:7,name:'Temaki',quantity:1,options:[{group:'Molho',value:'Picante'}]}]}
  ];

  const {batches,remainingByOrder}=buildKitchenBatches(orders,[7]);
  assert.equal(batches.length,1);
  assert.equal(batches[0].quantity,3);
  assert.deepEqual(batches[0].portions.map(({order,item})=>[order.id,item.id]),[[1,10],[2,20]]);
  assert.deepEqual(remainingByOrder.get(1).map(item=>item.id),[11]);
  assert.deepEqual(remainingByOrder.get(2).map(item=>item.id),[21]);
  assert.deepEqual(remainingByOrder.get(3).map(item=>item.id),[30]);
});

test('does not form a batch when eligible items occur in only one order',()=>{
  const order={id:1,status:'new',items:[{id:1,productId:7,name:'Temaki',quantity:2,options:[]}]};
  const result=buildKitchenBatches([order],[7]);
  assert.deepEqual(result.batches,[]);
  assert.deepEqual(result.remainingByOrder.get(1),order.items);
});

test('sorts options consistently and parses priority timestamps',()=>{
  const a={id:1,status:'new',items:[{id:1,productId:7,name:'Temaki',quantity:1,options:[{group:'B',value:'2'},{group:'A',value:'1'}]}]};
  const b={id:2,status:'new',items:[{id:2,productId:7,name:'Temaki',quantity:1,options:[{group:'A',value:'1'},{group:'B',value:'2'}]}]};
  assert.equal(buildKitchenBatches([a,b],[7]).batches[0].quantity,2);
  assert.equal(kitchenPriorityTimestamp({updated_at:'2026-12-25 12:00:00'}),Date.parse('2026-12-25T12:00:00Z'));
  assert.equal(kitchenPriorityTimestamp({updated_at:'invalid'}),Number.POSITIVE_INFINITY);
});
