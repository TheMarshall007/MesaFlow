import {useEffect,useMemo,useState} from 'react';
import {KitchenOrderCard,BatchCard} from '../kitchen/KitchenCards.jsx';
import {getKitchenLaneEntries,kitchenGroupingSummary} from '../../services/kitchen/order-groups.js';

const stages=[['new','Novo'],['preparing','Preparando'],['ready','Pronto']];

export default function OrderQueue({orders,eligibleProductIds=[],preferences,onPreferencesChange,permissions,onStatus,timing,allowGrouping=true,toolbarExtra}){
  const [,setTick]=useState(0);
  useEffect(()=>{const timer=setInterval(()=>setTick(tick=>tick+1),1000);return ()=>clearInterval(timer);},[]);
  const grouping=useMemo(()=>({enabled:allowGrouping&&preferences.grouped,eligibleProductIds}),[allowGrouping,preferences.grouped,eligibleProductIds]);
  const active=useMemo(()=>orders.filter(order=>!['served','cancelled'].includes(order.status)),[orders]);
  const batches=useMemo(()=>kitchenGroupingSummary(active,eligibleProductIds),[active,eligibleProductIds]);
  const lanes=useMemo(()=>stages.map(([status,label])=>{
    const stageOrders=active.filter(order=>order.status===status);
    const entries=getKitchenLaneEntries(stageOrders,grouping,preferences.prioritizeOldest);
    return {status,label,stageOrders,entries,individual:new Set(entries.filter(entry=>entry.kind==='order').map(entry=>entry.order.id))};
  }),[active,grouping,preferences.prioritizeOldest]);
  return <>
    <section className="kitchen-toolbar">
      <div className="kitchen-view-toggle" role="group" aria-label="Visualização dos pedidos">
        <button type="button" aria-pressed={preferences.view==='list'} className={preferences.view==='list'?'active':''} onClick={()=>onPreferencesChange({view:'list'})}>Lista</button>
        <button type="button" aria-pressed={preferences.view==='kanban'} className={preferences.view==='kanban'?'active':''} onClick={()=>onPreferencesChange({view:'kanban'})}>Quadro</button>
      </div>
      <button type="button" className="button small ghost" onClick={()=>onPreferencesChange({prioritizeOldest:!preferences.prioritizeOldest})} aria-pressed={preferences.prioritizeOldest}>{preferences.prioritizeOldest?'Prioridade por espera ativa':'Ordenar por espera'}</button>
      {allowGrouping&&<>
        <label className="kitchen-grouping-toggle"><input type="checkbox" checked={Boolean(preferences.grouped)} onChange={event=>onPreferencesChange({grouped:event.target.checked})}/> Agrupar iguais</label>
        <span className={grouping.enabled?'kitchen-grouping-summary':'kitchen-grouping-opportunities'}>{grouping.enabled?`${batches.unitCount} itens em ${batches.batchCount} lotes`:batches.batchCount?`${batches.batchCount} lotes possíveis`:'Nenhum lote possível agora'}</span>
      </>}
      {toolbarExtra}
    </section>
    <div className={preferences.view==='kanban'?'kitchen-kanban':'kitchen-list'}>{lanes.map(({status,label,stageOrders,entries,individual})=>{
      return <section className="kitchen-stage panel" key={status}><header className="kitchen-stage-heading"><h2>{label}</h2><span>{stageOrders.length} pedidos</span></header>
        {!entries.length?<p className="empty">Nenhum pedido nesta etapa.</p>:<div className="kitchen-stage-entries">{entries.map(entry=>entry.kind==='batch'
          ?<BatchCard key={entry.key} batch={entry.batch} timing={timing} permissions={permissions} onStatus={onStatus} prioritizeOldest={preferences.prioritizeOldest} ordersWithIndividualItems={individual}/>
          :<KitchenOrderCard key={entry.key} order={entry.order} items={entry.items} timing={timing} permissions={permissions} onStatus={onStatus} partial={grouping.enabled&&entry.items.length<entry.order.items.length}/>)}</div>}
      </section>;
    })}</div>
  </>;
}
