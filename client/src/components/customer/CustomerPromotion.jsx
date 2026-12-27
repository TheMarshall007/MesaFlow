import {useState} from 'react';
import ModalOverlay,{ModalCard} from '../ui/ModalOverlay.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';

export default function CustomerPromotion({promotion,products,guests,showPrice}){
  const [open,setOpen]=useState(false);
  if(!promotion)return null;
  const benefit=promotion.kind==='festival_benefit';
  return <section className="customer-offer">
    <div><p className="eyebrow">Promoção da casa · Hoje</p><h2>{promotion.name}</h2>
      <p>{benefit?`${promotion.benefit_per_guest} benefício(s) por participante do festival.`:'Preço especial em produtos selecionados.'}</p>
      {benefit&&guests>0&&<small>Sua comanda · {guests} participante(s) · até {guests*promotion.benefit_per_guest} benefício(s)</small>}
    </div>
    <button type="button" className="button ghost" onClick={()=>setOpen(true)}>Ver promoção</button>
    {open&&<ModalOverlay onDismiss={()=>setOpen(false)}><ModalCard className="dialog-card customer-dialog" aria-labelledby="offer-title">
      <DialogHeader id="offer-title" eyebrow="Promoção da casa" title={promotion.name} onClose={()=>setOpen(false)}/>
      <p className="offer-benefit">{benefit?`${promotion.benefit_per_guest} benefício(s) por participante`:'Preço promocional'}</p>
      <p className="subtle">Válida das {promotion.start_time} às {promotion.end_time}. Consulte os produtos elegíveis abaixo.</p>
      {benefit&&<p className="subtle">Participantes nesta comanda · {guests||0}</p>}
      <ul className="offer-products">{products.filter(p=>promotion.productIds?.includes(p.id)).map(p=><li key={p.id}>{p.name}</li>)}</ul>
    </ModalCard></ModalOverlay>}
  </section>;
}
