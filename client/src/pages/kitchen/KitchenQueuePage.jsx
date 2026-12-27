import FormField from '../../components/ui/FormField.jsx';
import OrderCard from '../../components/orders/OrderCard.jsx';
import {useModalActions} from '../../components/ui/ModalProvider.jsx';
import ModalOverlay, {ModalCard} from '../../components/ui/ModalOverlay.jsx';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {money} from '../../../../public/shared/formatting.js';
import {getServerClockAnchor,requestJson} from '../../services/api.js';
import {getKitchenLaneEntries,kitchenGroupingSummary} from '../../services/kitchen/order-groups.js';
import {kitchenPriorityTimestamp} from '../../../../public/features/kitchen/batching.js';
import {elapsedFromServerAnchor,formatKitchenElapsed} from '../../../../public/features/kitchen/timer.js';

const stages=[['new','Novo'],['preparing','Preparando'],['ready','Pronto']];
const statusLabels={new:'Novo',preparing:'Preparando',ready:'Pronto',served:'Entregue',cancelled:'Cancelado'};
const staffPath=slug=>`/api/restaurants/${encodeURIComponent(slug)}/staff`;

function elapsedLabel(updatedAt){
  const anchor=getServerClockAnchor();
  const elapsed=elapsedFromServerAnchor({...anchor,startedAt:updatedAt,nowPerformanceMs:performance.now()});
  return elapsed===null?'—':formatKitchenElapsed(elapsed);
}

function OrderActions({order,permissions,onStatus}){
  const buttons=[];
  if(order.status==='new'&&(permissions.advanceOrders||permissions.updateOrderStatus))buttons.push(['preparing','Iniciar']);
  if(order.status==='preparing'&&(permissions.advanceOrders||permissions.updateOrderStatus))buttons.push(['ready','Pronto']);
  if(order.status==='ready'&&permissions.markOrdersServed)buttons.push(['served','Entregue']);
  if(permissions.cancelOrders||permissions.updateOrderStatus)buttons.push(['cancelled','Cancelar']);
  return <div className="row-actions">{buttons.map(([status,label])=><button className={`button small ${status==='cancelled'?'ghost':''}`} type="button" key={status} onClick={()=>onStatus(order,status)}>{label}</button>)}</div>;
}

function KitchenOrderCard({order,items,permissions,onStatus,partial=false}){
  return <OrderCard className="row kitchen-order-list-row" title={`Mesa ${order.table_number} · ${order.tab_code}`} statusContent={<span className={`status ${order.status}`}>{statusLabels[order.status]||order.status}</span>} actions={<OrderActions order={order} permissions={permissions} onStatus={onStatus}/>} >
    <div className="row-sub">{items.map(item=><span key={item.id}>{item.quantity}× {item.name}{item.promoFreeQuantity?` · ${item.promoFreeQuantity} cortesia`:''}</span>)} · {new Date(order.created_at.replace(' ','T')+'Z').toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</div>
    {items.map(item=>item.note&&<div className="row-sub" key={`${item.id}-note`}>Observação: {item.note}</div>)}
    <div className="kitchen-order-elapsed" role="timer" aria-label={`Tempo neste estado: ${elapsedLabel(order.updated_at)}`}>Neste estado · {elapsedLabel(order.updated_at)}</div>
    {partial&&<div className="row-sub kitchen-order-group-note">Este pedido também contém itens agrupados; as ações mudam o pedido inteiro.</div>}
  </OrderCard>;
}

function BatchCard({batch,permissions,onStatus,prioritizeOldest,ordersWithIndividualItems}){
  const portions=[...batch.portions];
  if(prioritizeOldest)portions.sort((a,b)=>kitchenPriorityTimestamp(a.order)-kitchenPriorityTimestamp(b.order)||a.order.id-b.order.id||a.item.id-b.item.id);
  const orderCount=new Set(portions.map(({order})=>order.id)).size;
  return <article className="kitchen-batch-card"><header><div><strong>{batch.quantity}× {batch.name}</strong>{batch.options.length>0&&<p className="kitchen-batch-options">{batch.options.map(option=>`${option.group}: ${option.value}`).join(' · ')}</p>}</div><span className="kitchen-batch-badge">{orderCount} pedidos</span></header>
    <details><summary>Ver parcelas, mesas e observações</summary><ul className="kitchen-batch-sources">{portions.map(({order,item})=><li className="kitchen-batch-source" key={`${order.id}-${item.id}`}><div className="kitchen-batch-source-main"><strong>Mesa {order.table_number} · pedido #{order.id}</strong><span>{item.quantity}×</span></div>
      {item.options?.length>0&&<small>{item.options.map(option=>`${option.group}: ${option.value}`).join(' · ')}</small>}{item.note&&<small>Observação: {item.note}</small>}{item.promoFreeQuantity>0&&<small>{item.promoFreeQuantity} unidade(s) como cortesia</small>}
      <div className="kitchen-batch-source-elapsed"><small className="kitchen-elapsed-caption">Neste estado</small><span className="kitchen-order-elapsed" role="timer">{elapsedLabel(order.updated_at)}</span></div>
      {!ordersWithIndividualItems.has(order.id)&&<><small className="kitchen-order-group-note">A ação muda o pedido inteiro.</small><OrderActions order={order} permissions={permissions} onStatus={onStatus}/></>}
    </li>)}</ul></details>
  </article>;
}

function SuggestionDialog({products,eligibleProductIds,onClose,onSubmit}){
  const [productId,setProductId]=useState(''),[enabled,setEnabled]=useState(true),[reason,setReason]=useState(''),[saving,setSaving]=useState(false),[error,setError]=useState('');
  async function submit(event){event.preventDefault();setSaving(true);setError('');try{await onSubmit({productId:Number(productId),enabled,reason});onClose();}catch(saveError){setError(saveError.message);setSaving(false);}}
  return <ModalOverlay onDismiss={()=>{onClose();}}><ModalCard as="form" className="dialog-card kitchen-grouping-suggestion-form" role="dialog" aria-modal="true" aria-labelledby="kitchen-suggestion-title" onSubmit={submit}>
    <button type="button" className="dialog-close" aria-label="Fechar" onClick={onClose}>×</button><p className="eyebrow">SUGESTÃO PARA A GERÊNCIA</p><h2 id="kitchen-suggestion-title">Sugerir agrupamento</h2>
    <FormField>Produto<select required value={productId} onChange={event=>{const next=event.target.value;setProductId(next);setEnabled(!eligibleProductIds.includes(Number(next)));}}><option value="">Escolha um produto</option>{products.filter(product=>product.available).map(product=><option value={product.id} key={product.id}>{product.name}{eligibleProductIds.includes(product.id)?' · Agrupável':''}</option>)}</select></FormField>
    <FormField>Sugestão<select value={enabled?'true':'false'} onChange={event=>setEnabled(event.target.value==='true')}><option value="true" disabled={eligibleProductIds.includes(Number(productId))}>Habilitar agrupamento</option><option value="false" disabled={!eligibleProductIds.includes(Number(productId))}>Desabilitar agrupamento</option></select></FormField>
    <FormField>Motivo (opcional)<textarea maxLength="500" value={reason} onChange={event=>setReason(event.target.value)} placeholder="Como o preparo poderia ser feito em lote?"/></FormField>
    {error&&<p className="error-message" role="alert">{error}</p>}<div className="row-actions"><button className="button ghost" type="button" onClick={onClose}>Cancelar</button><button className="button primary" type="submit" disabled={saving||!productId}>{saving?'Enviando…':'Enviar recomendação'}</button></div>
  </ModalCard></ModalOverlay>;
}

export default function KitchenQueuePage({slug,initialState}){
  const {confirm:confirmModal}=useModalActions();
  const [data,setData]=useState(initialState),[view,setView]=useState(()=>{try{return localStorage.getItem(`mesaflow:kitchen-view:${slug}`)||'list';}catch{return 'list';}});
  const [prioritizeOldest,setPrioritizeOldest]=useState(()=>{try{return localStorage.getItem(`mesaflow:kitchen-prioritize-oldest:${slug}`)==='true';}catch{return false;}});
  const [suggesting,setSuggesting]=useState(false),[notice,setNotice]=useState(''),[tick,setTick]=useState(0);
  const permissions=data.currentUser.permissions||{},grouping=data.kitchenGrouping||{enabled:false,eligibleProductIds:[]};
  const orders=data.orders.filter(order=>!['served','cancelled'].includes(order.status));
  const availableBatches=useMemo(()=>kitchenGroupingSummary(orders,grouping.eligibleProductIds),[orders,grouping.eligibleProductIds]);

  const load=useCallback(async()=>setData(await requestJson(`${staffPath(slug)}/state`)),[slug]);
  useEffect(()=>{
    const stream=new EventSource(`${staffPath(slug)}/events`);
    const refresh=()=>load().catch(error=>setNotice(error.message));
    const recoveryPoll=setInterval(refresh,10000);
    stream.addEventListener('orders_changed',refresh);stream.addEventListener('calls_changed',refresh);stream.addEventListener('kitchen_grouping_changed',refresh);
    const clock=setInterval(()=>setTick(value=>value+1),1000);
    return ()=>{stream.close();clearInterval(clock);clearInterval(recoveryPoll);};
  },[load,slug]);

  async function changeStatus(order,status){
    if(status==='cancelled'&&!(await confirmModal(`Cancelar o pedido #${order.id}? A ação ficará registrada no histórico.`)))return;
    try{await requestJson(`${staffPath(slug)}/orders/${order.id}`,{method:'PATCH',body:JSON.stringify({status})});await load();}
    catch(error){setNotice(error.message);}
  }

  async function setGrouping(enabled){
    try{await requestJson(`${staffPath(slug)}/kitchen-grouping`,{method:'PATCH',body:JSON.stringify({enabled})});await load();}
    catch(error){setNotice(error.message);}
  }

  async function submitSuggestion(input){
    await requestJson(`${staffPath(slug)}/kitchen-grouping/recommendations`,{method:'POST',body:JSON.stringify(input)});
    setNotice('Recomendação enviada para a gerência.');
  }

  function changeView(next){setView(next);try{localStorage.setItem(`mesaflow:kitchen-view:${slug}`,next);}catch{}}
  function changePriority(next){setPrioritizeOldest(next);try{localStorage.setItem(`mesaflow:kitchen-prioritize-oldest:${slug}`,String(next));}catch{}}

  return <>
    <header className="topbar"><a className="wordmark" href={`/r/${encodeURIComponent(slug)}/equipe`}><span className="mark">M</span><span>{data.restaurant.name}</span></a><div className="top-meta"><span className="live-dot"/><span>Fila da cozinha ao vivo</span><button className="text-button" onClick={async()=>{try{await requestJson(`${staffPath(slug)}/logout`,{method:'POST'});location.assign(`/r/${encodeURIComponent(slug)}/equipe`);}catch(error){setNotice(error.message);}}}>Sair</button></div></header>
    <main className="page kitchen-page"><section className="hero"><div><p className="eyebrow">COZINHA · {data.restaurant.name}</p><h1>Fila de preparo.</h1><p>Pedidos ativos, agrupados por estado.</p></div></section>
      <section className="kitchen-toolbar"><div className="kitchen-view-toggle" role="group" aria-label="Visualização dos pedidos"><button type="button" aria-pressed={view==='list'} className={view==='list'?'active':''} onClick={()=>changeView('list')}>Lista</button><button type="button" aria-pressed={view==='kanban'} className={view==='kanban'?'active':''} onClick={()=>changeView('kanban')}>Quadro</button></div>
        <button type="button" className="button small ghost" onClick={()=>changePriority(!prioritizeOldest)} aria-pressed={prioritizeOldest}>{prioritizeOldest?'Prioridade por espera ativa':'Ordenar por espera'}</button>
        {permissions.kitchenQueue&&<><label className="kitchen-grouping-toggle"><input type="checkbox" checked={Boolean(grouping.enabled)} onChange={event=>setGrouping(event.target.checked)}/> Agrupar iguais</label><span className={grouping.enabled?'kitchen-grouping-summary':'kitchen-grouping-opportunities'}>{grouping.enabled?`${availableBatches.unitCount} itens em ${availableBatches.batchCount} lotes`:availableBatches.batchCount?`${availableBatches.batchCount} lotes possíveis`:'Nenhum lote possível agora'}</span>{!permissions.manageSettings&&<button type="button" className="button small ghost" onClick={()=>setSuggesting(true)}>Sugerir produto</button>}</>}
      </section>
      {notice&&<p role="status" className="kitchen-notice">{notice}</p>}
      <div className={view==='kanban'?'kitchen-kanban':'kitchen-list'}>{stages.map(([status,label])=>{
        const stageOrders=orders.filter(order=>order.status===status);
        const entries=getKitchenLaneEntries(stageOrders,grouping,prioritizeOldest);
        const ordersWithIndividualItems=new Set(entries.filter(entry=>entry.kind==='order').map(entry=>entry.order.id));
        return <section className="kitchen-stage panel" key={status}><header className="kitchen-stage-heading"><h2>{label}</h2><span>{stageOrders.length} pedidos</span></header>
          {!entries.length?<p className="empty">Nenhum pedido nesta etapa.</p>:<div className="kitchen-stage-entries">{entries.map(entry=>entry.kind==='batch'?<BatchCard key={entry.key} batch={entry.batch} permissions={permissions} onStatus={changeStatus} prioritizeOldest={prioritizeOldest} ordersWithIndividualItems={ordersWithIndividualItems}/>:<KitchenOrderCard key={entry.key} order={entry.order} items={entry.items} permissions={permissions} onStatus={changeStatus} partial={grouping.enabled&&entry.items.length<entry.order.items.length}/>)}</div>}
        </section>;
      })}</div>
      <p className="footer-note">Avançar o preparo e confirmar a entrega dependem das permissões da equipe.</p>
    </main>
    {suggesting&&<SuggestionDialog products={data.products||[]} eligibleProductIds={grouping.eligibleProductIds||[]} onClose={()=>setSuggesting(false)} onSubmit={submitSuggestion}/>}
  </>;
}
