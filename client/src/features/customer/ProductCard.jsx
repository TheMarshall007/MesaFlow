import {useState} from 'react';
import {money} from '../../../../public/shared/formatting.js';

export default function ProductCard({product,promotion,onAdd}){
  const [choices,setChoices]=useState(()=>Object.fromEntries((product.options||[]).map((group,index)=>[index,group.choices[0]||''])));
  const options=(product.options||[]).map((group,index)=>({group:group.name,value:choices[index]||''}));
  const promotedPrice=promotion?.prices?.[product.id]??product.price_cents;
  return <article className="product-card" data-product-card={product.id}>
    {product.imageUrl&&<img className="product-photo" src={product.imageUrl} alt={product.name} loading="lazy"/>}
    <div className="product-top"><div><h3>{product.name}</h3><p>{product.description}</p></div>
      <span className="price">{promotion&&<s>{money(product.price_cents)}</s>} {product.price_cents?money(promotedPrice):'Incluso'}</span>
    </div>
    {product.options?.length>0&&<div className="grid customer-product-options">{product.options.map((group,index)=><label className="field" key={`${product.id}-${group.name}`}>
      <span>{group.name}</span><select value={choices[index]||''} onChange={event=>setChoices(current=>({...current,[index]:event.target.value}))}>
        {group.choices.map(choice=><option value={choice} key={choice}>{choice}</option>)}
      </select>
    </label>)}</div>}
    <div className="product-bottom"><span className="subtle">{product.kind==='festival'?'Por pessoa':product.festival_eligible?'Elegível a benefício':''}</span>
      <button type="button" className="button primary small" onClick={()=>onAdd(product,options)}>Adicionar</button>
    </div>
  </article>;
}
