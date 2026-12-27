import StatusBadge from '../ui/StatusBadge.jsx';
import OrderCard from '../orders/OrderCard.jsx';
import {getServerClockAnchor} from '../../services/api.js';
import {kitchenPriorityTimestamp} from '../../../../public/features/kitchen/batching.js';
import {elapsedFromServerAnchor,formatKitchenElapsed} from '../../../../public/features/kitchen/timer.js';
const statusLabels={new:'Novo',preparing:'Preparando',ready:'Pronto',served:'Entregue',cancelled:'Cancelado'};
function elapsedLabel(updatedAt){
  const anchor=getServerClockAnchor();
  const elapsed=elapsedFromServerAnchor({...anchor,startedAt:updatedAt,nowPerformanceMs:performance.now()});
  return elapsed===null?'—':formatKitchenElapsed(elapsed);
}

export function OrderActions({order,permissions,onStatus}){
  const buttons=[];
  if(order.status==='new'&&(permissions.advanceOrders||permissions.updateOrderStatus))buttons.push(['preparing','Iniciar']);
  if(order.status==='preparing'&&(permissions.advanceOrders||permissions.updateOrderStatus))buttons.push(['ready','Pronto']);
  if(order.status==='ready'&&permissions.markOrdersServed)buttons.push(['served','Entregue']);
  if(permissions.cancelOrders&& !['served','cancelled'].includes(order.status))buttons.push(['cancelled','Cancelar']);
  return <div className="row-actions">{buttons.map(([status,label])=><button className={`button small ${status==='cancelled'?'ghost':''}`} type="button" key={status} onClick={()=>onStatus(order,status)}>{label}</button>)}</div>;
}

export function KitchenOrderCard({order,items,permissions,onStatus,partial=false}){
  return <OrderCard className="row kitchen-order-list-row" title={`Mesa ${order.table_number} · ${order.tab_code}`} statusContent={<StatusBadge status={order.status} label={statusLabels[order.status]||order.status}/>} actions={<OrderActions order={order} permissions={permissions} onStatus={onStatus}/>} >
    <div className="row-sub">{items.map(item=><span key={item.id}>{item.quantity}× {item.name}{item.promoFreeQuantity?` · ${item.promoFreeQuantity} cortesia`:''}</span>)} · {new Date(order.created_at.replace(' ','T')+'Z').toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})}</div>
    {items.map(item=>item.note&&<div className="row-sub" key={`${item.id}-note`}>Observação: {item.note}</div>)}
    <div className="kitchen-order-elapsed" role="timer" aria-label={`Tempo neste estado: ${elapsedLabel(order.updated_at)}`}>Neste estado · {elapsedLabel(order.updated_at)}</div>
    {partial&&<div className="row-sub kitchen-order-group-note">Este pedido também contém itens agrupados; as ações mudam o pedido inteiro.</div>}
  </OrderCard>;
}

export function BatchCard({batch,permissions,onStatus,prioritizeOldest,ordersWithIndividualItems}){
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

