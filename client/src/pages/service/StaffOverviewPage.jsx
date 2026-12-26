import EmptyState from '../../components/ui/EmptyState.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import {money} from '../../../../public/shared/formatting.js';

function CallRow({call,onAction,canManage}){
  return <article className="row"><div className="row-main"><div className="row-title">Mesa {call.table_number} · {call.tab_code} <StatusBadge status={call.status}/></div><div className="row-sub">{call.message} · {call.created_at?new Date(`${call.created_at.replace(' ','T')}Z`).toLocaleString('pt-BR')+' · ':''}Responsável: {call.assigned_name||'equipe'}{call.claimed_name?` · Atendendo: ${call.claimed_name}`:''}</div></div>{canManage&&<div className="row-actions">{call.status==='open'&&<button className="button small" onClick={()=>onAction(call,'claim')}>Assumir</button>}{call.status!=='done'&&<button className="button small ghost" onClick={()=>onAction(call,'done')}>Concluir</button>}</div>}</article>;
}

function OrderRow({order}){
  const total=order.items.reduce((sum,item)=>sum+Math.max(0,item.quantity-(item.promoFreeQuantity||0)-(item.promoDiscountQuantity||0))*(item.unitPriceCents||0)+(item.promoDiscountQuantity||0)*(item.promoDiscountPriceCents??item.unitPriceCents??0),0);
  return <article className="row"><div className="row-main"><div className="row-title">Pedido #{order.id} · Mesa {order.table_number} · {order.tab_code} <StatusBadge status={order.status}/></div><div className="row-sub">{order.items.map(item=>`${item.quantity}× ${item.name}`).join(' · ')}{total?` · ${money(total)}`:''}</div></div></article>;
}

export default function StaffOverviewPage({data,onView,onAction}){
  const activeOrders=data.orders.filter(order=>!['served','cancelled'].includes(order.status));
  const openCalls=data.calls.filter(call=>call.status!=='done');
  return <><section className="grid three"><article className="panel"><p className="eyebrow">SALÃO</p><h2>{data.tabs.filter(tab=>tab.status==='open').length}</h2><p className="muted">Comandas abertas</p></article><article className="panel"><p className="eyebrow">COZINHA</p><h2>{activeOrders.length}</h2><p className="muted">Pedidos em andamento</p></article><article className="panel"><p className="eyebrow">ATENDIMENTO</p><h2>{openCalls.length}</h2><p className="muted">Chamados pendentes</p></article></section><section className="panel"><header className="panel-head"><h2>Fila de chamados</h2><button className="button small ghost" onClick={()=>onView('calls')}>Ver todos</button></header>{openCalls.length?openCalls.slice(0,4).map(call=><CallRow key={call.id} call={call} onAction={onAction} canManage={Boolean(data.currentUser.permissions?.manageCalls)}/>):<EmptyState>Nenhum chamado pendente.</EmptyState>}</section><section className="panel"><header className="panel-head"><h2>Pedidos recentes</h2><button className="button small ghost" onClick={()=>onView('orders')}>Ver cozinha</button></header>{activeOrders.length?activeOrders.slice(0,5).map(order=><OrderRow key={order.id} order={order}/>):<EmptyState>Nenhum pedido nessa fila.</EmptyState>}</section></>;
}
