import {buildKitchenBatches,kitchenPriorityTimestamp} from '../../../../public/features/kitchen/batching.js';

export function getKitchenLaneEntries(orders,grouping={},prioritizeOldest=false){
  const grouped=grouping.enabled
    ?buildKitchenBatches(orders,grouping.eligibleProductIds)
    :{batches:[],remainingByOrder:new Map(orders.map(order=>[order.id,order.items]) )};
  const entries=grouped.batches.map(batch=>({kind:'batch',key:batch.key,batch,timestamp:Math.min(...batch.portions.map(({order})=>kitchenPriorityTimestamp(order)))}));
  for(const order of orders){
    const items=grouped.remainingByOrder.get(order.id);
    if(items?.length)entries.push({kind:'order',key:`order:${order.id}`,order,items,timestamp:kitchenPriorityTimestamp(order)});
  }
  if(prioritizeOldest)entries.sort((a,b)=>{
    const difference=a.timestamp-b.timestamp;
    return Number.isFinite(difference)&&difference!==0?difference:a.key.localeCompare(b.key);
  });
  return entries;
}

export function kitchenGroupingSummary(orders,eligibleProductIds){
  const batches=buildKitchenBatches(orders,eligibleProductIds).batches;
  return {batchCount:batches.length,unitCount:batches.reduce((sum,batch)=>sum+batch.quantity,0)};
}
