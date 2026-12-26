import {elapsedFromServerAnchor,formatKitchenElapsed} from './timer.js';
import {buildKitchenBatches,kitchenPriorityTimestamp} from './batching.js';

export function createKitchenFeature({api,notify,esc,fmtDate,statusLabel,staffShell,openInternalDialog,loadStaff,bindStaff,getSlug,getServerClockAnchor}){
  const slug=getSlug();
  let kitchenTimerInterval=null,kitchenOrderSnapshot=null,kitchenPrioritizeOldest=false,kitchenPriorityPreferenceSlug='',kitchenOrderView='list';
  const kitchenChangedOrderIds=new Set(),kitchenChangedItemIds=new Set();
  function kitchenGroupingSettingsView(d){
    const eligible=new Set(d.kitchenGrouping?.eligibleProductIds||[]),products=(d.products||[]).filter(product=>product.kind==='menu');
    const productRows=products.map(product=>{const enabled=eligible.has(product.id);return `<article class="row kitchen-grouping-product"><div class="row-main"><div class="row-title">${esc(product.name)} <span class="status ${enabled?'ready':'closed'}">${enabled?'Agrupável':'Individual'}</span></div><div class="row-sub">Mesmo produto e opções iguais podem ser preparados juntos.</div></div><div class="row-actions"><button type="button" class="button small ${enabled?'ghost':'primary'}" data-kitchen-group-product="${product.id}" data-enabled="${!enabled}">${enabled?'Desabilitar agrupamento':'Habilitar agrupamento'}</button></div></article>`;}).join('');
    const recommendations=d.kitchenGrouping?.recommendations||[],recommendationRows=recommendations.map(item=>`<article class="row kitchen-grouping-recommendation"><div class="row-main"><div class="row-title">${item.requestedEnabled?'Habilitar':'Desabilitar'}: ${esc(item.productName)}</div><div class="row-sub">Sugerido por ${esc(item.requestedByName)} · ${item.reason?esc(item.reason):'Sem justificativa.'}</div></div><div class="row-actions"><button type="button" class="button small primary" data-kitchen-group-decision="${item.id}" data-decision="approved">Aprovar</button><button type="button" class="button small ghost" data-kitchen-group-decision="${item.id}" data-decision="rejected">Rejeitar</button></div></article>`).join('');
    return `<section class="panel settings-section kitchen-grouping-settings" id="settings-kitchen-grouping"><div class="panel-head"><div><p class="eyebrow">PRODUÇÃO</p><h3>Agrupamento da cozinha</h3><p class="subtle">Escolha os produtos que podem ser preparados em lote. A operação pode ligar ou desligar a visualização compartilhada no Kanban.</p></div></div><div class="rows kitchen-grouping-products">${productRows||'<p class="empty">Nenhum produto de cardápio disponível.</p>'}</div><h3 class="kitchen-grouping-subheading">Recomendações da cozinha</h3><div class="rows kitchen-grouping-recommendations">${recommendationRows||'<p class="empty">Nenhuma recomendação pendente.</p>'}</div></section>`;
  }
  function kitchenOrderListRow(order,permissions={},visibleItems=order.items){
    const actions=[];if(order.status==='new'&&(permissions.advanceOrders||permissions.updateOrderStatus))actions.push(`<button class="button small" data-new-status="${order.id}" data-status="preparing">Iniciar</button>`);if(order.status==='preparing'&&(permissions.advanceOrders||permissions.updateOrderStatus))actions.push(`<button class="button small" data-new-status="${order.id}" data-status="ready">Pronto</button>`);if(order.status==='ready'&&permissions.markOrdersServed)actions.push(`<button class="button small" data-new-status="${order.id}" data-status="served">Entregue</button>`);if(permissions.cancelOrders||permissions.updateOrderStatus)actions.push(`<button class="button small ghost" data-new-status="${order.id}" data-status="cancelled">Cancelar</button>`);
    const partial=visibleItems.length<order.items.length,items=visibleItems.map(item=>`${item.quantity}× ${esc(item.name)}${item.promoFreeQuantity?` · ${item.promoFreeQuantity} cortesia`:''}`).join(' · '),notes=visibleItems.map(item=>item.note?`<div class="row-sub">Nota: ${esc(item.note)}</div>`:'').join('');
    return `<article class="row kitchen-order-list-row" data-kitchen-order-id="${order.id}"><div class="row-main"><div class="row-title">Mesa ${order.table_number} · ${esc(order.tab_code)} <span class="status ${order.status}">${statusLabel[order.status]}</span></div><div class="row-sub">${items} · ${order.created_at?fmtDate(order.created_at):''}</div>${notes}${partial?'<div class="row-sub kitchen-order-group-note">Este pedido também tem itens agrupados; a ação muda o pedido inteiro.</div>':''}</div><div class="row-actions">${actions.join('')}</div></article>`;
  }
  function updateKitchenElapsedTimers(){
    const nowPerformanceMs=performance.now();
    document.querySelectorAll('[data-kitchen-state-start]').forEach(node=>{
      const elapsed=elapsedFromServerAnchor({startedAt:node.dataset.kitchenStateStart,serverTimeMs:getServerClockAnchor().serverTimeMs,anchorPerformanceMs:getServerClockAnchor().anchorPerformanceMs,nowPerformanceMs});
      const label=elapsed===null?'—':formatKitchenElapsed(elapsed);
      node.textContent=label;
      node.setAttribute('aria-label',elapsed===null?'Tempo neste estado indisponível':`Tempo neste estado: ${label}`);
    });
  }
  function stopKitchenElapsedTimer(){if(kitchenTimerInterval!==null){clearInterval(kitchenTimerInterval);kitchenTimerInterval=null;}}
  function startKitchenElapsedTimer(){
    stopKitchenElapsedTimer();
    if(kitchenOrderView!=='kanban')return;
    updateKitchenElapsedTimers();
    kitchenTimerInterval=window.setInterval(updateKitchenElapsedTimers,1000);
  }

  function kitchenOrderActions(order,permissions,fromBatch=false){
    const nextStatus={new:'preparing',preparing:'ready',ready:'served'}[order.status],nextLabel={preparing:'Iniciar preparo',ready:'Marcar pronto',served:'Marcar entregue'}[nextStatus],actions=[];
    const canAdvance=nextStatus==='served'?permissions.markOrdersServed:permissions.advanceOrders||permissions.updateOrderStatus;
    if(nextStatus&&canAdvance)actions.push(`<button type="button" class="button small" data-new-status="${order.id}" data-status="${nextStatus}">${fromBatch?`${nextLabel} · pedido #${order.id}`:nextLabel}</button>`);
    if(permissions.cancelOrders||permissions.updateOrderStatus)actions.push(`<button type="button" class="button small ghost" data-new-status="${order.id}" data-status="cancelled">${fromBatch?`Cancelar pedido #${order.id}`:'Cancelar'}</button>`);
    return actions;
  }
  function kitchenKanbanCard(order,permissions={},visibleItems=order.items){
    const actions=kitchenOrderActions(order,permissions),items=visibleItems.map(item=>`<li data-kitchen-item-id="${item.id}"><strong>${item.quantity}× ${esc(item.name)}</strong>${item.options?.length?`<small>${item.options.map(option=>`${esc(option.group)}: ${esc(option.value)}`).join(' · ')}</small>`:''}${item.promoFreeQuantity?`<small>${item.promoFreeQuantity} unidade(s) como cortesia</small>`:''}${item.note?`<small>Observação: ${esc(item.note)}</small>`:''}</li>`).join('');
    const stateStart=esc(order.updated_at||'');
    const partialNote=visibleItems.length<order.items.length?'<p class="kitchen-order-group-note">Este pedido também tem itens agrupados. A ação de status vale para o pedido inteiro.</p>':'';
    const received=order.created_at?`<span class="kitchen-kanban-created">Recebido às ${fmtDate(order.created_at)}</span>`:'';
    return `<article class="kitchen-kanban-card" data-kitchen-order-id="${order.id}"><header><div class="kitchen-card-order-heading"><strong>Pedido #${order.id}</strong>${received}</div><div class="kitchen-kanban-times"><span class="kitchen-elapsed-caption">Neste estado</span><span class="kitchen-order-elapsed" role="timer" data-kitchen-state-start="${stateStart}" aria-label="Tempo neste estado indisponível">—</span></div></header><p class="kitchen-kanban-table">Mesa ${esc(order.table_number)} <span>·</span> ${esc(order.tab_code)}</p>${partialNote}<ul>${items}</ul>${actions.length?`<footer>${actions.join('')}</footer>`:''}</article>`;
  }
  function loadKitchenPriorityPreference(){
    if(kitchenPriorityPreferenceSlug===slug)return;
    kitchenPriorityPreferenceSlug=slug;
    try{kitchenPrioritizeOldest=localStorage.getItem(`mesaflow:kitchen-prioritize-oldest:${slug}`)==='true';}catch{kitchenPrioritizeOldest=false;}
  }
  function saveKitchenPriorityPreference(enabled){
    kitchenPrioritizeOldest=enabled;
    try{localStorage.setItem(`mesaflow:kitchen-prioritize-oldest:${slug}`,String(enabled));}catch{}
  }
  function kitchenBatchCard(batch,permissions,actionOrders,ordersWithIndividualItems,prioritizeOldest=false){
    const portions=[...batch.portions];if(prioritizeOldest)portions.sort((a,b)=>kitchenPriorityTimestamp(a.order)-kitchenPriorityTimestamp(b.order)||a.order.id-b.order.id||a.item.id-b.item.id);
    const sourceRows=portions.map(({order,item})=>{
      let actions=[];
      if(!ordersWithIndividualItems.has(order.id)&&!actionOrders.has(order.id)){actions=kitchenOrderActions(order,permissions,true);if(actions.length)actionOrders.add(order.id);}
      const note=item.note?`<small>Observação: ${esc(item.note)}</small>`:'<small>Sem observação específica</small>',options=item.options?.length?`<small>${item.options.map(option=>`${esc(option.group)}: ${esc(option.value)}`).join(' · ')}</small>`:'';
      const received=order.created_at?`<small>Recebido às ${fmtDate(order.created_at)}</small>`:'';
      return `<li class="kitchen-batch-source" data-kitchen-order-id="${order.id}" data-kitchen-item-id="${item.id}"><div class="kitchen-batch-source-main"><strong>Mesa ${esc(order.table_number)} · pedido #${order.id}</strong><span>${item.quantity}×</span></div>${received}${options}${note}${item.promoFreeQuantity?`<small>${item.promoFreeQuantity} unidade(s) como cortesia</small>`:''}<div class="kitchen-batch-source-elapsed"><small class="kitchen-elapsed-caption">Neste estado</small><span class="kitchen-order-elapsed" role="timer" data-kitchen-state-start="${esc(order.updated_at||'')}" aria-label="Tempo neste estado indisponível">—</span></div>${actions.length?`<small class="kitchen-order-group-note">A ação muda o pedido inteiro.</small><div class="kitchen-batch-source-actions">${actions.join('')}</div>`:''}</li>`;
    }).join('');
    const optionLabel=batch.options.length?`<p class="kitchen-batch-options">${batch.options.map(option=>`${esc(option.group)}: ${esc(option.value)}`).join(' · ')}</p>`:'';
    const orderCount=new Set(batch.portions.map(({order})=>order.id)).size;
    return `<article class="kitchen-batch-card"><header><div><strong>${batch.quantity}× ${esc(batch.name)}</strong>${optionLabel}</div><span class="kitchen-batch-badge">${orderCount} pedidos</span></header><details><summary>Ver ${batch.portions.length} parcela(s), mesas e observações</summary><ul class="kitchen-batch-sources">${sourceRows}</ul></details></article>`;
  }
  function observeKitchenOrderChanges(orders){
    const next=new Map(orders.map(order=>[order.id,{status:order.status,updatedAt:order.updated_at,items:new Map(order.items.map(item=>[item.id,JSON.stringify(item)]))}]));
    if(kitchenOrderSnapshot){
      const removedOrders=[...kitchenOrderSnapshot.keys()].filter(id=>!next.has(id)),removedItems=[];
      for(const [id,current] of next){const previous=kitchenOrderSnapshot.get(id);if(!previous){kitchenChangedOrderIds.add(id);for(const itemId of current.items.keys())kitchenChangedItemIds.add(itemId);continue;}if(previous.status!==current.status||previous.updatedAt!==current.updatedAt)kitchenChangedOrderIds.add(id);for(const [itemId,signature] of current.items)if(previous.items.get(itemId)!==signature){kitchenChangedOrderIds.add(id);kitchenChangedItemIds.add(itemId);}for(const itemId of previous.items.keys())if(!current.items.has(itemId)){kitchenChangedOrderIds.add(id);kitchenChangedItemIds.add(itemId);removedItems.push(`item do pedido #${id}`);}}
      if(removedOrders.length||removedItems.length){const changes=[...removedOrders.map(id=>`pedido #${id}`),...removedItems];notify(`${changes.join(', ')} saiu da fila/agrupamento; quadro atualizado.`);}
    }
    kitchenOrderSnapshot=next;
  }
  function kitchenKanban(orders,permissions={},grouping={},prioritizeOldest=false){
    const stages=[['new','Novo'],['preparing','Preparando'],['ready','Pronto']],available=buildKitchenBatches(orders,grouping.eligibleProductIds),grouped=grouping.enabled?available:{batches:[],remainingByOrder:new Map(orders.map(order=>[order.id,order.items]))};
    return `<div class="kitchen-kanban">${stages.map(([status,label])=>{
      const stageOrders=orders.filter(order=>order.status===status),stageBatches=grouped.batches.filter(batch=>batch.status===status),ordersWithIndividualItems=new Set(stageOrders.filter(order=>grouped.remainingByOrder.has(order.id)).map(order=>order.id)),actionOrders=new Set();
      const cards=[
        ...stageBatches.map(batch=>({html:kitchenBatchCard(batch,permissions,actionOrders,ordersWithIndividualItems,prioritizeOldest),timestamp:Math.min(...batch.portions.map(({order})=>kitchenPriorityTimestamp(order))),key:`batch:${batch.key}`})),
        ...stageOrders.filter(order=>grouped.remainingByOrder.has(order.id)).map(order=>({html:kitchenKanbanCard(order,permissions,grouped.remainingByOrder.get(order.id)),timestamp:kitchenPriorityTimestamp(order),key:`order:${order.id}`}))
      ];
      if(prioritizeOldest)cards.sort((a,b)=>{const difference=a.timestamp-b.timestamp;return Number.isFinite(difference)&&difference!==0?difference:a.key.localeCompare(b.key);});
      return `<section class="kitchen-kanban-column" aria-labelledby="kitchen-column-${status}"><header><h3 id="kitchen-column-${status}">${label}</h3><span class="kitchen-kanban-count">${stageOrders.length}</span></header>${cards.length?`<div class="kitchen-kanban-cards">${cards.map(card=>card.html).join('')}</div>`:'<p class="kitchen-kanban-empty">Nenhum pedido</p>'}</section>`;
    }).join('')}</div>`;
  }
  function kitchenGroupedList(orders,permissions={},grouping={},prioritizeOldest=false){
    const stages=[['new','Novo'],['preparing','Preparando'],['ready','Pronto']],available=buildKitchenBatches(orders,grouping.eligibleProductIds),grouped=grouping.enabled?available:{batches:[],remainingByOrder:new Map(orders.map(order=>[order.id,order.items]))};
    return `<div class="kitchen-grouped-list">${stages.map(([status,label])=>{
      const stageOrders=orders.filter(order=>order.status===status),stageBatches=grouped.batches.filter(batch=>batch.status===status),ordersWithIndividualItems=new Set(stageOrders.filter(order=>grouped.remainingByOrder.has(order.id)).map(order=>order.id)),actionOrders=new Set();
      const entries=[
        ...stageBatches.map(batch=>({html:kitchenBatchCard(batch,permissions,actionOrders,ordersWithIndividualItems,prioritizeOldest),timestamp:Math.min(...batch.portions.map(({order})=>kitchenPriorityTimestamp(order))),key:`batch:${batch.key}`})),
        ...stageOrders.filter(order=>grouped.remainingByOrder.has(order.id)).map(order=>({html:kitchenOrderListRow(order,permissions,grouped.remainingByOrder.get(order.id)),timestamp:kitchenPriorityTimestamp(order),key:`order:${order.id}`}))
      ];
      if(prioritizeOldest)entries.sort((a,b)=>{const difference=a.timestamp-b.timestamp;return Number.isFinite(difference)&&difference!==0?difference:a.key.localeCompare(b.key);});
      return `<section class="kitchen-list-stage" aria-labelledby="kitchen-list-${status}"><header><h3 id="kitchen-list-${status}">${label}</h3><span class="kitchen-kanban-count">${stageOrders.length}</span></header>${entries.length?`<div class="kitchen-list-stage-items">${entries.map(entry=>entry.html).join('')}</div>`:'<p class="kitchen-kanban-empty">Nenhum pedido</p>'}</section>`;
    }).join('')}</div>`;
  }
  function orderRows(orders,permissions={}){if(!orders.length)return '<div class="empty">Nenhum pedido nessa fila.</div>';return `<div class="rows">${orders.map(order=>kitchenOrderListRow(order,permissions)).join('')}</div>`;}
  function ordersView(d){const active=d.orders.filter(o=>!['served','cancelled'].includes(o.status));return `<section class="panel"><div class="panel-head"><div><p class="eyebrow">COZINHA</p><h2>Pedidos em andamento</h2></div><span class="status new">${active.length} ativos</span></div>${orderRows(active,d.currentUser.permissions)}</section><section class="panel"><h3>Histórico recente</h3>${orderRows(d.orders.filter(o=>['served','cancelled'].includes(o.status)).slice(0,15),d.currentUser.permissions)}</section>`;}
  function renderKitchen(d){
    const orders=d.orders.filter(order=>!['served','cancelled'].includes(order.status)),permissions=d.currentUser.permissions,grouping=d.kitchenGrouping||{enabled:false,eligibleProductIds:[]};
    loadKitchenPriorityPreference();
    observeKitchenOrderChanges(orders);
    const potentialBatches=buildKitchenBatches(orders,grouping.eligibleProductIds).batches,totalGroupedUnits=potentialBatches.reduce((sum,batch)=>sum+batch.quantity,0);
    const groupingControl=permissions.kitchenQueue?`<label class="kitchen-grouping-toggle"><input type="checkbox" data-kitchen-group-toggle ${grouping.enabled?'checked':''}> Agrupar iguais</label>`:'';
    const groupingSummary=permissions.kitchenQueue?(grouping.enabled?`<span class="kitchen-grouping-summary">${totalGroupedUnits?`${totalGroupedUnits} ${totalGroupedUnits===1?'item':'itens'} em ${potentialBatches.length} ${potentialBatches.length===1?'lote':'lotes'}`:'Nenhum item agrupado'}</span>`:`<span class="kitchen-grouping-opportunities" title="Conta só produtos habilitados que aparecem em pedidos diferentes no mesmo estado">${potentialBatches.length?`${potentialBatches.length} ${potentialBatches.length===1?'lote possível':'lotes possíveis'}`:'Nenhum lote possível agora'}</span>`):'';
    const priorityToggle=permissions.kitchenQueue?`<label class="kitchen-priority-toggle"><input type="checkbox" data-kitchen-priority-toggle ${kitchenPrioritizeOldest?'checked':''}> Mais antigos primeiro</label>`:'';
    const suggestionButton=permissions.kitchenQueue&&!permissions.manageSettings?'<button type="button" class="button small ghost" data-kitchen-group-suggest>Sugerir produto</button>':'';
    const viewToggle=`<div class="kitchen-view-toggle" role="group" aria-label="Visualização dos pedidos"><button type="button" data-kitchen-view="list" aria-pressed="${kitchenOrderView==='list'}" class="${kitchenOrderView==='list'?'active':''}">Lista</button><button type="button" data-kitchen-view="kanban" aria-pressed="${kitchenOrderView==='kanban'}" class="${kitchenOrderView==='kanban'?'active':''}">Quadro</button></div>`;
    const content=kitchenOrderView==='kanban'?kitchenKanban(orders,permissions,grouping,kitchenPrioritizeOldest):kitchenGroupedList(orders,permissions,grouping,kitchenPrioritizeOldest);
    staffShell(d,`<section class="panel kitchen-orders-panel"><div class="panel-head kitchen-orders-head"><div><p class="eyebrow">PRODUÇÃO</p><h2>Fila da cozinha</h2></div><div class="kitchen-orders-tools"><span class="status new">${orders.length} pedidos</span>${groupingControl}${groupingSummary}${priorityToggle}${suggestionButton}${viewToggle}</div></div>${content}</section>`);
    document.querySelectorAll('[data-kitchen-view]').forEach(button=>button.addEventListener('click',()=>{kitchenOrderView=button.dataset.kitchenView;renderKitchen(d);}));
    document.querySelector('[data-kitchen-group-suggest]')?.addEventListener('click',()=>showKitchenGroupingSuggestion(d));
    document.querySelectorAll('[data-kitchen-order-id],[data-kitchen-item-id]').forEach(node=>{if(kitchenChangedOrderIds.has(Number(node.dataset.kitchenOrderId))||kitchenChangedItemIds.has(Number(node.dataset.kitchenItemId))){node.classList.add('kitchen-order-changed');setTimeout(()=>node.classList.remove('kitchen-order-changed'),4500);}});kitchenChangedOrderIds.clear();kitchenChangedItemIds.clear();
    bindStaff(d);
    if(kitchenOrderView==='kanban')startKitchenElapsedTimer();else stopKitchenElapsedTimer();
  }
  function showKitchenGroupingSuggestion(d){
    const dialog=openInternalDialog('dialog operations-dialog kitchen-grouping-suggestion-dialog'),groupable=new Set(d.kitchenGrouping?.eligibleProductIds||[]),products=d.products.filter(product=>product.available);
    dialog.innerHTML=`<section class="dialog-card"><button type="button" class="dialog-close" data-suggestion-close aria-label="Fechar">×</button><p class="eyebrow">MELHORIA DA COZINHA</p><h2>Sugerir agrupamento</h2><p class="subtle">Recomende à gerência se um produto pode ser preparado em lote. A decisão vale para os próximos pedidos.</p><form data-kitchen-group-recommendation><label class="field"><span>Produto</span><select name="productId" required>${products.map(product=>`<option value="${product.id}" data-groupable="${groupable.has(product.id)}">${esc(product.name)}${groupable.has(product.id)?' · agrupamento ativo':''}</option>`).join('')}</select></label><label class="field"><span>Recomendação</span><select name="enabled" required><option value="true">Habilitar agrupamento</option><option value="false">Desabilitar agrupamento</option></select></label><label class="field"><span>Motivo (opcional)</span><textarea name="reason" rows="3" maxlength="500" placeholder="Ex.: preparo da base em conjunto agiliza a montagem"></textarea></label><footer class="row-actions"><button type="button" class="button ghost" data-suggestion-close>Cancelar</button><button type="submit" class="button primary">Enviar à gerência</button></footer></form></section>`;
    const form=dialog.querySelector('[data-kitchen-group-recommendation]'),productSelect=form.elements.productId,enabledSelect=form.elements.enabled;
    const syncRecommendation=()=>{const current=productSelect.selectedOptions[0]?.dataset.groupable==='true';for(const option of enabledSelect.options)option.disabled=option.value===String(current);enabledSelect.value=String(!current);};
    dialog.querySelectorAll('[data-suggestion-close]').forEach(button=>button.onclick=()=>dialog.close());
    productSelect.addEventListener('change',syncRecommendation);syncRecommendation();
    form.addEventListener('submit',async event=>{event.preventDefault();const values=new FormData(form),submit=form.querySelector('[type="submit"]');submit.disabled=true;try{await api(`/api/restaurants/${encodeURIComponent(slug)}/staff/kitchen-grouping/recommendations`,{method:'POST',body:JSON.stringify({productId:Number(values.get('productId')),enabled:values.get('enabled')==='true',reason:values.get('reason')})});dialog.close();notify('Recomendação enviada para a gerência.');await loadStaff();}catch(error){notify(error.message);submit.disabled=false;}});
  }

  function bindControls(d){
    document.querySelector('[data-kitchen-group-toggle]')?.addEventListener('change',async event=>{try{await api(`/api/restaurants/${encodeURIComponent(slug)}/staff/kitchen-grouping`,{method:'PATCH',body:JSON.stringify({enabled:event.currentTarget.checked})});await loadStaff();}catch(error){notify(error.message);}});
    document.querySelector('[data-kitchen-priority-toggle]')?.addEventListener('change',event=>{saveKitchenPriorityPreference(event.currentTarget.checked);renderKitchen(d);});
    document.querySelectorAll('[data-kitchen-group-product]').forEach(button=>button.onclick=async()=>{try{await api(`/api/restaurants/${encodeURIComponent(slug)}/staff/kitchen-grouping/products/${button.dataset.kitchenGroupProduct}`,{method:'PATCH',body:JSON.stringify({enabled:button.dataset.enabled==='true'})});await loadStaff();}catch(error){notify(error.message);}});
    document.querySelectorAll('[data-kitchen-group-decision]').forEach(button=>button.onclick=async()=>{try{await api(`/api/restaurants/${encodeURIComponent(slug)}/staff/kitchen-grouping/recommendations/${button.dataset.kitchenGroupDecision}`,{method:'PATCH',body:JSON.stringify({decision:button.dataset.decision})});notify(button.dataset.decision==='approved'?'Recomenda\u00e7\u00e3o aprovada.':'Recomenda\u00e7\u00e3o rejeitada.');await loadStaff();}catch(error){notify(error.message);}});
  }
  return {renderKitchen,kitchenGroupingSettingsView,kitchenOrderListRow,ordersView,bindControls,stopKitchenElapsedTimer};
}
