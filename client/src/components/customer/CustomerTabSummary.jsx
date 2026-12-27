import StatusBadge from '../ui/StatusBadge.jsx';
import {money} from '../../../../public/shared/formatting.js';
import {pricedItemTotal as itemTotal} from '../../services/orders/order-pricing.js';
const orderStatusLabels={new:'Novo',preparing:'Preparando',ready:'Pronto',served:'Entregue',cancelled:'Cancelado'};
function formatPromotionItem(item){
  if(item.promoFreeQuantity)return `${item.promoFreeQuantity} de ${item.quantity} grátis${item.promotionName?` · ${item.promotionName}`:''}`;
  if(item.promoDiscountQuantity)return `${item.promoDiscountQuantity} de ${item.quantity} com preço especial${item.promotionName?` · ${item.promotionName}`:''}`;
  return item.promotionName?`Promoção: ${item.promotionName}`:'';
}

export default function CustomerTabSummary({customer,tab,orderTotal}){
  return <>
      <section className="menu-section" id="my-tab"><div className="section-heading"><h2>Sua comanda</h2><span>Atualizada ao vivo</span></div>
        {!customer.orders.length?<div className="empty">Ainda não há pedidos nesta comanda. Escolha algo do cardápio para começar.</div>:<><div className="rows">{customer.orders.map(order=><article className="row" key={order.id}><div className="row-main"><div className="row-title">Pedido #{order.id} <StatusBadge status={order.status} label={orderStatusLabels[order.status]||order.status}/></div><div className="row-sub">{order.items.map(item=><span key={item.id}>{item.quantity}× {item.name}{formatPromotionItem(item)?` · ${formatPromotionItem(item)}`:''}</span>)}</div></div><strong>{money(order.items.reduce((sum,item)=>sum+itemTotal(item),0))}</strong></article>)}</div><div className="panel customer-total-panel"><div className="row-title">Festival registrado: {tab.festivalGuests} participante(s)</div><p className="subtle">O valor dos pedidos é estimado; pagamentos são feitos com a equipe do restaurante.</p><div className="cart-total"><span>Total estimado</span><span>{money(orderTotal)}</span></div></div></>}
      </section>
  </>;
}
