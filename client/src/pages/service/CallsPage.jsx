import {formatDateTime as date} from '../../services/dates/format-date.js';
import {pricedItemTotal as itemTotal} from '../../services/orders/order-pricing.js';
import ModalOverlay, {ModalCard} from '../../components/ui/ModalOverlay.jsx';
import {useState} from 'react';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import StaffOrderComposerDialog from '../../components/service/StaffOrderComposerDialog.jsx';
import {money} from '../../../../public/shared/formatting.js';

function CallRow({call,data,onAction,onOrder,onTab}){
  const tab=data.tabs.find(item=>item.id===call.tab_id),orders=data.orders.filter(order=>order.tab_id===call.tab_id&&order.status!=='cancelled');
  const total=orders.reduce((sum,order)=>sum+order.items.reduce((amount,item)=>amount+itemTotal(item),0),0);
  const permissions=data.currentUser.permissions||{};
  return <article className="row"><div className="row-main"><div className="row-title">Mesa {call.table_number} · {call.tab_code} <StatusBadge status={call.status}/></div><div className="row-sub">{call.message} · {date(call.created_at)} · Responsável: {call.assigned_name||'equipe'}</div>{call.claimed_name&&<div className="row-sub">Atendendo: {call.claimed_name}</div>}{tab&&<div className="row-sub">{tab.festival_guests||0} festivais · Total estimado {money(total)}</div>}</div><div className="row-actions">{call.status==='open'&&permissions.manageCalls&&<button className="button small" onClick={()=>onAction(call,'claim')}>Assumir</button>}{call.status==='claimed'&&tab?.status==='open'&&permissions.placeOrders&&<button className="button small" onClick={()=>onOrder(tab)}>Lançar pedido</button>}<button className="button small ghost" onClick={()=>onTab(tab||call.tab_id)}>Ver comanda</button>{call.status!=='done'&&permissions.manageCalls&&<button className="button small ghost" onClick={()=>onAction(call,'done')}>Concluir</button>}</div></article>;
}

function ArrivalRow({arrival,canManage,onAction}){
  return <article className="row"><div className="row-main"><div className="row-title">Mesa {arrival.table_number} · {arrival.tab_code} <StatusBadge status="new" label="Chegou agora"/></div><div className="row-sub">{arrival.label||'Cliente iniciou a comanda pelo QR'} · {date(arrival.arrived_at)} · Ainda sem pedido</div></div>{canManage&&<div className="row-actions"><button className="button small" onClick={()=>onAction(arrival,'arrival-done')}>Registrar atendimento</button></div>}</article>;
}

function TabDialog({tab,orders,onClose}){
  const active=orders.filter(order=>order.tab_id===tab.id&&order.status!=='cancelled');
  const total=active.reduce((sum,order)=>sum+order.items.reduce((amount,item)=>amount+itemTotal(item),0),0);
  return <ModalOverlay onDismiss={()=>{onClose();}}><ModalCard as="section" className="dialog-card call-tab-dialog" role="dialog" aria-modal="true" aria-labelledby="call-tab-title"><button type="button" className="dialog-close" aria-label="Fechar comanda" onClick={onClose}>×</button><p className="eyebrow">MESA {tab.table_number} · {tab.code}</p><h2 id="call-tab-title">Comanda da mesa {tab.table_number}</h2><p className="subtle">{tab.label||tab.code} · {tab.festival_guests||0} participante(s) do festival · {tab.status==='open'?'Aberta':'Encerrada'}</p><div className="tab-audit-times"><div><span>Aberta em</span><strong>{date(tab.opened_at)}</strong></div><div><span>{tab.status==='open'&&tab.closed_at?'Último encerramento':'Encerrada em'}</span><strong>{date(tab.closed_at)||'Em aberto'}</strong></div></div>{active.length?active.map(order=><article className="call-tab-order" key={order.id}><header className="call-tab-order-heading"><strong>Pedido #{order.id} · {date(order.created_at)}</strong><StatusBadge status={order.status}/></header>{order.items.map((item,index)=><p key={item.id||index}>{item.quantity}× {item.name}{item.options?.length?` · ${item.options.map(option=>`${option.group}: ${option.value}`).join(' · ')}`:''}{item.note?` · ${item.note}`:''}</p>)}</article>):<EmptyState>Ainda não há pedidos nesta comanda.</EmptyState>}<div className="cart-total call-tab-total"><span>Total estimado</span><strong>{money(total)}</strong></div><p className="hint">Pedidos cancelados não entram no total estimado. Fechamento feito pela equipe.</p><button type="button" className="button ghost full" onClick={onClose}>Fechar comanda</button></ModalCard></ModalOverlay>;
}

export default function CallsPage({slug,data,onAction,onRefresh}){
  const [selectedTab,setSelectedTab]=useState(null),[orderTab,setOrderTab]=useState(null);
  const arrivals=data.arrivals||[],calls=data.calls||[],active=calls.filter(call=>call.status!=='done'),completed=calls.filter(call=>call.status==='done').slice(0,10);
  const permissions=data.currentUser.permissions||{};
  return <><section className="panel"><p className="eyebrow">CHEGADAS</p><h2>Clientes que acabaram de chegar</h2><p className="subtle">Aparecem quando alguém abre a comanda pelo QR e ainda não fez pedido. Isso não é um chamado.</p>{arrivals.length?arrivals.map(arrival=><ArrivalRow key={`arrival-${arrival.id}`} arrival={arrival} canManage={Boolean(permissions.manageArrivals)} onAction={onAction}/>):<EmptyState>Nenhuma chegada aguardando atenção.</EmptyState>}</section><section className="panel"><p className="eyebrow">FILA COMPARTILHADA</p><h2>Chamados de atendimento</h2>{active.length?active.map(call=><CallRow key={call.id} call={call} data={data} onAction={onAction} onOrder={setOrderTab} onTab={tab=>setSelectedTab(typeof tab==='number'?data.tabs.find(item=>item.id===tab):tab)}/>):<EmptyState>Nenhum chamado pendente.</EmptyState>}</section><section className="panel"><h3>Concluídos recentemente</h3>{completed.length?completed.map(call=><CallRow key={call.id} call={call} data={data} onAction={onAction} onOrder={setOrderTab} onTab={tab=>setSelectedTab(typeof tab==='number'?data.tabs.find(item=>item.id===tab):tab)}/>):<EmptyState>Nenhum chamado concluído recentemente.</EmptyState>}</section>{selectedTab&&<TabDialog tab={selectedTab} orders={data.orders} onClose={()=>setSelectedTab(null)}/ >}{orderTab&&<StaffOrderComposerDialog slug={slug} tab={orderTab} data={data} onClose={()=>setOrderTab(null)} onSent={async()=>{setOrderTab(null);await onRefresh();}}/>}</>;
}
