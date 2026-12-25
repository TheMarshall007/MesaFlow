export function kitchenOptionsSignature(options=[]){
  return JSON.stringify([...options].map(option=>({group:String(option.group??''),value:String(option.value??'')})).sort((a,b)=>a.group.localeCompare(b.group,'pt-BR')||a.value.localeCompare(b.value,'pt-BR')));
}

export function kitchenPriorityTimestamp(order){
  const value=order?.updated_at;if(typeof value!=='string'||!value.trim())return Number.POSITIVE_INFINITY;
  const text=value.trim(),normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(text)?text.replace(' ','T')+'Z':text,timestamp=Date.parse(normalized);
  return Number.isFinite(timestamp)?timestamp:Number.POSITIVE_INFINITY;
}

export function buildKitchenBatches(orders,eligibleProductIds){
  const eligible=new Set(eligibleProductIds||[]),groups=new Map(),remainingByOrder=new Map();
  for(const order of orders)for(const item of order.items){
    if(!eligible.has(item.productId)){
      const remaining=remainingByOrder.get(order.id)||[];remaining.push(item);remainingByOrder.set(order.id,remaining);continue;
    }
    const optionKey=kitchenOptionsSignature(item.options),key=JSON.stringify([order.status,item.productId,optionKey]);
    let batch=groups.get(key);if(!batch){batch={key,status:order.status,productId:item.productId,name:item.name,options:item.options||[],quantity:0,portions:[]};groups.set(key,batch);}
    batch.quantity+=Number(item.quantity)||0;batch.portions.push({order,item});
  }
  const batches=[];
  for(const batch of groups.values()){
    if(new Set(batch.portions.map(({order})=>order.id)).size>1)batches.push(batch);
    else {const portion=batch.portions[0],remaining=remainingByOrder.get(portion.order.id)||[];remaining.push(...batch.portions.map(entry=>entry.item));remainingByOrder.set(portion.order.id,remaining);}
  }
  return {batches:batches.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')||a.key.localeCompare(b.key)),remainingByOrder};
}
