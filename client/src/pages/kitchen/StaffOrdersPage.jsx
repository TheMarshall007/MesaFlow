import OrderQueue from '../../components/orders/OrderQueue.jsx';
import useOrderViewPreferences from '../../hooks/team/useOrderViewPreferences.js';
import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import {parseTimestamp as timestamp} from '../../services/dates/format-date.js';
import FeedbackMessage from '../../components/ui/FeedbackMessage.jsx';
import PanelHeader from '../../components/ui/PanelHeader.jsx';
import OrderCard from '../../components/orders/OrderCard.jsx';
import {useModalActions} from '../../components/ui/ModalProvider.jsx';
import {useEffect,useState} from 'react';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import EmptyState from '../../components/ui/EmptyState.jsx';
import {requestJson} from '../../services/api.js';
import {staffApiPath} from '../../hooks/team/useStaffState.js';

const stages={new:['preparing','Iniciar preparo'],preparing:['ready','Marcar como pronto'],ready:['served','Confirmar entrega']};
function elapsed(value,now){const start=timestamp(value);if(!Number.isFinite(start))return '—';const seconds=Math.max(0,Math.floor((now-start)/1000)),hours=Math.floor(seconds/3600),minutes=Math.floor(seconds%3600/60),rest=seconds%60;return hours?`${hours}:${String(minutes).padStart(2,'0')}:${String(rest).padStart(2,'0')}`:`${String(minutes).padStart(2,'0')}:${String(rest).padStart(2,'0')}`;}

function SimpleStaffOrdersPage({slug,data,onRefresh}){
  const {notify}=useNotifications();
  const {confirm:confirmModal}=useModalActions();
  const [now,setNow]=useState(Date.now()),[busy,setBusy]=useState(false);
  const permissions=data.currentUser.permissions||{};
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(timer);},[]);
  async function changeStatus(order,status){
    if(status==='cancelled'&&!(await confirmModal(`Cancelar o pedido #${order.id}?`)))return;
    setBusy(true);notify('');try{await requestJson(staffApiPath(slug,`/orders/${order.id}`),{method:'PATCH',body:JSON.stringify({status})});await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setBusy(false);}
  }
  const orders=[...data.orders].sort((a,b)=>timestamp(a.created_at)-timestamp(b.created_at));
  const active=orders.filter(order=>!['served','cancelled'].includes(order.status)),history=orders.filter(order=>['served','cancelled'].includes(order.status));
  function orderCard(order){const next=stages[order.status],mayAdvance=permissions.advanceOrders||permissions.updateOrderStatus;
    const actions=<div className="row-actions">{next&&((order.status==='ready'&&permissions.markOrdersServed)||(order.status!=='ready'&&mayAdvance))&&<button className="button small" disabled={busy} onClick={()=>changeStatus(order,next[0])}>{next[1]}</button>}{permissions.cancelOrders&&order.status!=='cancelled'&&order.status!=='served'&&<button className="button small ghost" disabled={busy} onClick={()=>changeStatus(order,'cancelled')}>Cancelar</button>}</div>;
    return <OrderCard key={order.id} className="row staff-order-row" title={`Pedido #${order.id} · Mesa ${order.table_number} · ${order.tab_code}`} status={order.status} actions={actions}><div className="row-sub">Pedido às {new Date(timestamp(order.created_at)).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})} · Neste estado {elapsed(order.updated_at,now)}</div><div className="row-sub">{order.items.map(item=>`${item.quantity}× ${item.name}${item.promoFreeQuantity?` · ${item.promoFreeQuantity} cortesia`:''}`).join(' · ')}</div>{order.items.filter(item=>item.note).map(item=><div className="row-sub" key={`note-${item.id}`}>Observação: {item.note}</div>)}</OrderCard>;
  }
  return <><section className="panel"><PanelHeader><div><p className="eyebrow">COZINHA E SALÃO</p><h2>Pedidos em andamento</h2><p className="subtle">O contador mostra há quanto tempo cada pedido está no estado atual.</p></div></PanelHeader>{active.length?active.map(orderCard):<EmptyState>Nenhum pedido em andamento.</EmptyState>}</section>{history.length>0&&<details className="panel"><summary>Pedidos concluídos ou cancelados ({history.length})</summary><div className="rows">{history.slice(0,30).map(orderCard)}</div></details>}</>;
}


function ManagedOrderQueue({slug,data,onRefresh}){
  const {notify}=useNotifications();
  const {confirm:confirmModal}=useModalActions();
  const permissions=data.currentUser.permissions||{};
  const grouping=data.kitchenGrouping||{eligibleProductIds:[]};
  const [preferences,setPreferences]=useOrderViewPreferences(slug,data.currentUser.id,'management',false);
  const [busy,setBusy]=useState(false);
  async function changeStatus(order,status){
    if(busy)return;
    if(status==='cancelled'&&!(await confirmModal(`Cancelar o pedido #${order.id}? A ação ficará registrada no histórico.`)))return;
    setBusy(true);
    try{await requestJson(staffApiPath(slug,`/orders/${order.id}`),{method:'PATCH',body:JSON.stringify({status})});await onRefresh();}
    catch(error){notify(error.message,{type:'error'});}
    finally{setBusy(false);}
  }
  const history=data.orders.filter(order=>['served','cancelled'].includes(order.status));
  return <>
    <section className="panel kitchen-page">
      <PanelHeader><div><p className="eyebrow">GESTÃO DO SALÃO</p><h2>Pedidos em andamento</h2><p className="subtle">As opções de visualização são pessoais.</p></div></PanelHeader>
      {busy&&<p role="status">Atualizando pedido…</p>}
      <OrderQueue orders={data.orders} eligibleProductIds={grouping.eligibleProductIds} preferences={preferences}
        onPreferencesChange={setPreferences} permissions={busy?{}:permissions} onStatus={changeStatus} timing={data.orderTiming}/>
    </section>
    {history.length>0&&<details className="panel"><summary>Pedidos concluídos ou cancelados ({history.length})</summary><div className="rows">{history.slice(0,30).map(order=>
      <OrderCard key={order.id} className="row staff-order-row" title={`Pedido #${order.id} · Mesa ${order.table_number} · ${order.tab_code}`} status={order.status}>
        <div className="row-sub">{order.items.map(item=>`${item.quantity}× ${item.name}`).join(' · ')}</div>
      </OrderCard>)}</div></details>}
  </>;
}

export default function StaffOrdersPage(props){
  const permissions=props.data.currentUser.permissions||{};
  return permissions.manageSettings||permissions.kitchenQueue
    ?<ManagedOrderQueue {...props}/>:<SimpleStaffOrdersPage {...props}/>;
}
