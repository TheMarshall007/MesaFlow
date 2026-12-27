import {useState} from 'react';
import ModalOverlay,{ModalCard} from '../ui/ModalOverlay.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import QuantityStepper from '../orders/QuantityStepper.jsx';
import {money} from '../../../../public/shared/formatting.js';

export default function ProductCustomizeDialog({product,showPrice,onClose,onAdd}){
  const [choices,setChoices]=useState(()=>Object.fromEntries((product.options||[]).map((g,i)=>[i,g.choices[0]||''])));
  const [quantity,setQuantity]=useState(1),[note,setNote]=useState('');
  const options=(product.options||[]).map((g,i)=>({group:g.name,value:choices[i]||''}));
  return <ModalOverlay onDismiss={onClose}><ModalCard as="form" className="dialog-card customer-dialog" aria-labelledby="customize-title"
    onSubmit={e=>{e.preventDefault();onAdd(options,quantity,note.trim());}}>
    <DialogHeader id="customize-title" eyebrow="Personalizar prato" title={product.name} onClose={onClose}/>
    <p className="subtle">{product.description}</p>
    {(product.options||[]).map((group,i)=><label className="field" key={i}>{group.name}<select value={choices[i]} onChange={e=>setChoices(v=>({...v,[i]:e.target.value}))}>
      {group.choices.map(choice=><option key={choice}>{choice}</option>)}
    </select></label>)}
    <label className="field">Observação opcional<textarea maxLength={240} value={note} onChange={e=>setNote(e.target.value)} placeholder="Ex.: limão separado"/></label>
    <QuantityStepper quantity={quantity} onDecrease={()=>setQuantity(q=>Math.max(1,q-1))} onIncrease={()=>setQuantity(q=>Math.min(30,q+1))}/>
    <button className="button primary full" type="submit">Adicionar ao pedido</button>
  </ModalCard></ModalOverlay>;
}
