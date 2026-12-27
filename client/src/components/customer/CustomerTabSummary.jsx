import ModalOverlay,{ModalCard} from '../ui/ModalOverlay.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import DialogTotal from '../ui/DialogTotal.jsx';
import DialogScrollRegion from '../ui/DialogScrollRegion.jsx';
import {money} from '../../../../public/shared/formatting.js';
import {pricedItemTotal} from '../../services/orders/order-pricing.js';
import {orderLabels,visibleFlag} from '../../services/customer/customer-ui.js';

export default function CustomerTabSummary({customer,tab,onClose}){
  const showItems=visibleFlag(customer.qr?.show_items),showTotal=visibleFlag(customer.qr?.show_total),showPrice=visibleFlag(customer.qr?.show_prices);
  const benefits=showItems?customer.orders.flatMap(order=>order.items).reduce((sum,item)=>{
    const free=Number(item.promoFreeQuantity||0),discount=Number(item.promoDiscountQuantity||0),unit=Number(item.unitPriceCents||0);
    return {units:sum.units+free+discount,savings:sum.savings+free*unit+discount*(unit-Number(item.promoDiscountPriceCents??unit))};
  },{units:0,savings:0}):{units:0,savings:0};
  return <ModalOverlay onDismiss={onClose}><ModalCard className="dialog-card customer-dialog customer-tab-dialog" aria-labelledby="customer-tab-title">
    <DialogHeader id="customer-tab-title" title="Minha comanda" onClose={onClose}/>
    <div className="customer-tab-meta"><span>Mesa <b>{String(tab.tableNumber).padStart(2,'0')}</b> · Comanda <b>{tab.code}</b></span><span className="customer-badge is-ready">{tab.status==='closed'?'Encerrada':'Aberta'}</span></div>
    <p className="subtle">Acompanhe os itens enviados e o total da mesa.</p>
    <div className="customer-tab-lines"><DialogScrollRegion label="Itens da comanda">
      {showItems&&customer.orders.map(order=><section className="customer-tab-order" key={order.id}>
        <p className="eyebrow">Pedido #{order.id}</p>
        {order.items.map((item,index)=><div className="customer-tab-item" key={item.id||index}>
          <div><strong>{item.quantity} × {item.name}</strong> <span className={'customer-badge status-'+order.status}>{orderLabels[order.status]||order.status}</span>
          {item.promotionName&&<small className="customer-promotion-note">Promoção · {item.promotionName}
            {!!item.promoFreeQuantity&&<> · {item.promoFreeQuantity} de {item.quantity} como cortesia</>}
            {!!item.promoDiscountQuantity&&<> · {item.promoDiscountQuantity} de {item.quantity} com preço especial</>}
          </small>}
          {item.options?.length>0&&<small>{item.options.map(o=>`${o.group}: ${o.value}`).join(' · ')}</small>}
          {item.note&&<small>{item.note}</small>}</div>
          {showPrice&&<b className="dish-price">{money(pricedItemTotal(item))}</b>}
        </div>)}
      </section>)}
      {showItems&&!customer.orders.length&&<p className="subtle">Ainda não há pedidos nesta comanda.</p>}
    </DialogScrollRegion></div>
    {showTotal&&showPrice&&benefits.units>0&&<div className="customer-benefit-summary">
      <span>Benefícios do festival · {benefits.units} unidade(s)</span><strong>− {money(benefits.savings)}</strong>
    </div>}
    {showTotal&&customer.totalCents!=null&&<DialogTotal label="Total da comanda" value={money(customer.totalCents)}/>}
  </ModalCard></ModalOverlay>;
}
