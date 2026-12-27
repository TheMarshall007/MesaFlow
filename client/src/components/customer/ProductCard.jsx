import {useState} from 'react';
import {money} from '../../../../public/shared/formatting.js';
import ProductCustomizeDialog from './ProductCustomizeDialog.jsx';
import {visibleFlag} from '../../services/customer/customer-ui.js';

export default function ProductCard({product,promotion,onAdd,canOrder=true,featured=false}){
  const [open,setOpen]=useState(false);
  const showPrice=visibleFlag(product.showPrice);
  const price=promotion?.prices?.[product.id]??product.price_cents;
  return <article className={'customer-dish'+(featured?' customer-dish-featured':'')} data-product-card={product.id}>
    {product.imageUrl?<img className="dish-photo" src={product.imageUrl} alt={product.name} loading={featured?'eager':'lazy'}/>:<div className="dish-placeholder" aria-hidden="true">✦</div>}
    <div className="dish-copy">
      {featured&&<p className="eyebrow">Destaque da casa</p>}
      <h3>{product.name}</h3><p className="dish-description">{product.description}</p>
      <div className="dish-footer">
        {showPrice&&<span className="dish-price">{promotion&&price!==product.price_cents&&<s>{money(product.price_cents)}</s>}{product.price_cents?money(price):'Incluso'}</span>}
        {canOrder&&<button type="button" className={featured?'button ghost':'dish-add'} aria-label={`Adicionar ${product.name}`} onClick={()=>setOpen(true)}>{featured?'Adicionar':'+'}</button>}
      </div>
      {Boolean(product.festival_eligible)&&<small className="dish-benefit">Elegível a benefício do festival</small>}
    </div>
    {open&&<ProductCustomizeDialog product={product} promotion={promotion} showPrice={showPrice} onClose={()=>setOpen(false)} onAdd={(options,quantity,note)=>{onAdd(product,options,quantity,note);setOpen(false);}}/>}
  </article>;
}
