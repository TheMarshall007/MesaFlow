import ManagementPanel from '../../components/ui/ManagementPanel.jsx';
import CallCard from '../../components/service/CallCard.jsx';
import OrderCard from '../../components/orders/OrderCard.jsx';
import {formatDateTime} from '../../services/dates/format-date.js';
import {orderItemsTotal} from '../../services/orders/order-pricing.js';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import {money} from '../../../../public/shared/formatting.js';

function CallRow({call,onAction,canManage}){
  const description=<div className="row-sub">{call.message} · {formatDateTime(call.created_at)}{call.created_at?' · ':''}Responsável: {call.assigned_name||'equipe'}{call.claimed_name?` · Atendendo: ${call.claimed_name}`:''}</div>;
  const actions=canManage&&<>{call.status==='open'&&<button className="button small" onClick={()=>onAction(call,'claim')}>Assumir</button>}{call.status!=='done'&&<button className="button small ghost" onClick={()=>onAction(call,'done')}>Concluir</button>}</>;
  return <CallCard call={call} description={description} actions={actions}/>;
}
function OrderRow({order}){
  const total=orderItemsTotal(order.items);
  return <OrderCard title={`Pedido #${order.id} · Mesa ${order.table_number} · ${order.tab_code}`} status={order.status}><div className="row-sub">{order.items.map(item=>`${item.quantity}× ${item.name}`).join(' · ')}{total?` · ${money(total)}`:''}</div></OrderCard>;
}

export default function StaffOverviewPage({data,onView,onAction}){
  const activeOrders=data.orders.filter(order=>!['served','cancelled'].includes(order.status));
  const openCalls=data.calls.filter(call=>call.status!=='done');
  return <><section className="grid three"><article className="panel"><p className="eyebrow">SALÃO</p><h2>{data.tabs.filter(tab=>tab.status==='open').length}</h2><p className="muted">Comandas abertas</p></article><article className="panel"><p className="eyebrow">COZINHA</p><h2>{activeOrders.length}</h2><p className="muted">Pedidos em andamento</p></article><article className="panel"><p className="eyebrow">ATENDIMENTO</p><h2>{openCalls.length}</h2><p className="muted">Chamados pendentes</p></article></section><ManagementPanel type="overview" title="Fila de chamados" actions={<> <button className="button small ghost" onClick={()=>onView('calls')}>Ver todos</button> </>}>{openCalls.length?openCalls.slice(0,4).map(call=><CallRow key={call.id} call={call} onAction={onAction} canManage={Boolean(data.currentUser.permissions?.manageCalls)}/>):<EmptyState>Nenhum chamado pendente.</EmptyState>}</ManagementPanel><ManagementPanel type="overview" title="Pedidos recentes" actions={<> <button className="button small ghost" onClick={()=>onView('orders')}>Ver cozinha</button> </>}>{activeOrders.length?activeOrders.slice(0,5).map(order=><OrderRow key={order.id} order={order}/>):<EmptyState>Nenhum pedido nessa fila.</EmptyState>}</ManagementPanel></>;
}
