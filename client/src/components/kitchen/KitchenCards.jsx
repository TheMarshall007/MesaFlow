import OrderTimingBadge from '../orders/OrderTimingBadge.jsx';
import {kitchenPriorityTimestamp} from '../../../../public/features/kitchen/batching.js';
import './order-work-card.css';

export function OrderActions({order,permissions,onStatus}){
  const buttons=[];
  if(order.status==='new'&&(permissions.advanceOrders||permissions.updateOrderStatus))buttons.push(['preparing','Iniciar']);
  if(order.status==='preparing'&&(permissions.advanceOrders||permissions.updateOrderStatus))buttons.push(['ready','Pronto']);
  if(order.status==='ready'&&permissions.markOrdersServed)buttons.push(['served','Entregue']);
  if(permissions.cancelOrders&&!['served','cancelled'].includes(order.status))buttons.push(['cancelled','Cancelar']);
  return buttons.length>0&&<div className="order-work-actions">{buttons.map(([status,label])=><button className={'button small '+(status==='cancelled'?'ghost':'primary')} type="button" key={status} onClick={()=>onStatus(order,status)}>{label}</button>)}</div>;
}

function ItemOptions({item}){
  return <>{item.options?.length>0&&<div className="order-work-options">{item.options.map(option=>option.group+': '+option.value).join(' · ')}</div>}
    {item.note&&<div className="order-work-note">Observação: {item.note}</div>}</>;
}

export function KitchenOrderCard({order,items,permissions,onStatus,partial=false,timing}){
  return <article className="order-work-card">
    <header className="order-work-header">
      <div className="order-work-identity"><p>Pedido #{order.id}</p><h3>Mesa {order.table_number}</h3><span>Comanda {order.tab_code}</span></div>
      <OrderTimingBadge order={order} settings={timing}/>
    </header>
    <ul className="order-work-items" aria-label="Itens para preparar">{items.map(item=><li key={item.id}>
      <span className="order-work-quantity">{item.quantity}×</span><div><strong>{item.name}</strong><ItemOptions item={item}/>
      {item.promoFreeQuantity>0&&<small className="order-work-options">{item.promoFreeQuantity} cortesia(s)</small>}</div>
    </li>)}</ul>
    {partial&&<p className="order-work-hint">Este pedido também contém itens agrupados. As ações mudam o pedido inteiro.</p>}
    <OrderActions order={order} permissions={permissions} onStatus={onStatus}/>
  </article>;
}

export function BatchCard({batch,permissions,onStatus,prioritizeOldest,ordersWithIndividualItems,timing}){
  const portions=[...batch.portions];
  if(prioritizeOldest)portions.sort((a,b)=>kitchenPriorityTimestamp(a.order)-kitchenPriorityTimestamp(b.order)||a.order.id-b.order.id||a.item.id-b.item.id);
  const oldest=portions.reduce((a,b)=>kitchenPriorityTimestamp(a.order)<=kitchenPriorityTimestamp(b.order)?a:b).order;
  const orderCount=new Set(portions.map(({order})=>order.id)).size;
  return <article className="order-work-card order-work-batch">
    <header className="order-work-header"><div className="order-work-identity"><p>Lote · {orderCount} pedidos</p><h3>{batch.quantity}× {batch.name}</h3></div>
      <OrderTimingBadge order={oldest} settings={timing}/></header>
    {batch.options.length>0&&<p className="order-work-options">{batch.options.map(option=>option.group+': '+option.value).join(' · ')}</p>}
    {timing?.showElapsed!==false&&<p className="order-work-hint">Tempo do pedido mais antigo no lote.</p>}
    <details className="order-work-details"><summary>Ver mesas</summary>
      <ul className="order-work-items order-batch-entries">{portions.map(({order,item})=><li key={order.id+'-'+item.id}>
        <span className="order-work-quantity">{item.quantity}×</span><div className="order-batch-entry">
          <div className="order-batch-entry-heading"><strong>Mesa {order.table_number} · Pedido #{order.id}</strong>
            <OrderTimingBadge order={order} settings={timing} compact/></div>
          <div className="order-work-options">Comanda {order.tab_code}</div><ItemOptions item={item}/>
          {item.promoFreeQuantity>0&&<small className="order-work-options">{item.promoFreeQuantity} cortesia(s)</small>}
          {!ordersWithIndividualItems.has(order.id)&&<><p className="order-work-hint">A ação muda o pedido inteiro.</p><OrderActions order={order} permissions={permissions} onStatus={onStatus}/></>}
        </div>
      </li>)}</ul>
    </details>
  </article>;
}
