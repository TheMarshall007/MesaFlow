import DialogHeader from '../ui/DialogHeader.jsx';
import ModalOverlay,{ModalCard} from '../ui/ModalOverlay.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import {money} from '../../../../public/shared/formatting.js';
import {pricedItemTotal} from '../../services/orders/order-pricing.js';
import {formatDateTime as date} from '../../services/dates/format-date.js';

export default function TabDetailsDialog({tab,orders,onClose,priceItem=pricedItemTotal}){
  const active=orders.filter(order=>order.tab_id===tab.id&&order.status!=='cancelled');
  const total=active.reduce((sum,order)=>sum+order.items.reduce((amount,item)=>amount+priceItem(item),0),0);
  return <ModalOverlay onDismiss={()=>{onClose();}}><ModalCard as="section" className="dialog-card call-tab-dialog" role="dialog" aria-modal="true" aria-labelledby="call-tab-title"><DialogHeader id="call-tab-title" title={`Comanda da mesa ${tab.table_number}`} onClose={onClose} eyebrow={`MESA ${tab.table_number} · ${tab.code}`} closeLabel="Fechar comanda"/><p className="subtle">{tab.label||tab.code} · {tab.festival_guests||0} participante(s) do festival · {tab.status==='open'?'Aberta':'Encerrada'}</p><div className="tab-audit-times"><div><span>Aberta em</span><strong>{date(tab.opened_at)}</strong></div><div><span>{tab.status==='open'&&tab.closed_at?'Último encerramento':'Encerrada em'}</span><strong>{date(tab.closed_at)||'Em aberto'}</strong></div></div>{active.length?active.map(order=><article className="call-tab-order" key={order.id}><header className="call-tab-order-heading"><strong>Pedido #{order.id} · {date(order.created_at)}</strong><StatusBadge status={order.status} label={order.auto_no_prep?'Registrado sem preparo':undefined}/></header>{order.items.map((item,index)=><p key={item.id||index}>{item.quantity}× {item.name}{item.options?.length?` · ${item.options.map(option=>`${option.group}: ${option.value}`).join(' · ')}`:''}{item.note?` · ${item.note}`:''}</p>)}</article>):<EmptyState>Ainda não há pedidos nesta comanda.</EmptyState>}<div className="cart-total call-tab-total"><span>Total estimado</span><strong>{money(total)}</strong></div><p className="hint">Pedidos cancelados não entram no total estimado. Fechamento feito pela equipe.</p><button type="button" className="button ghost full" onClick={onClose}>Fechar comanda</button></ModalCard></ModalOverlay>;
}

