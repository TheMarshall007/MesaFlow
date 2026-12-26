import {useMemo,useState} from 'react';
import {requestJson} from '../../services/api.js';

const dayNames=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const today=()=>new Date().toISOString().slice(0,10);

export default function PromotionEditorDialog({slug,promotion,products,onClose,onSaved}){
  const [name,setName]=useState(promotion?.name||''),[kind,setKind]=useState(promotion?.kind||'discount');
  const [selected,setSelected]=useState(()=>new Set((promotion?.productIds||[]).map(Number)));
  const [days,setDays]=useState(()=>new Set((promotion?.days||[]).map(Number)));
  const [benefit,setBenefit]=useState(String(promotion?.benefit_per_guest||1));
  const [discountPrice,setDiscountPrice]=useState(()=>{const prices=Object.values(promotion?.prices||{});return prices.length?(Number(prices[0])/100).toFixed(2):'';});
  const [startTime,setStartTime]=useState(promotion?.start_time||'00:00'),[endTime,setEndTime]=useState(promotion?.end_time||'23:59');
  const [startsOn,setStartsOn]=useState(promotion?.starts_on||today()),[endsOn,setEndsOn]=useState(promotion?.ends_on||'');
  const [active,setActive]=useState(promotion?Boolean(promotion.active):true),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const eligibleProducts=useMemo(()=>products.filter(product=>product.kind==='menu'&&(kind==='discount'||product.festival_eligible)),[products,kind]);
  function toggle(setter,current,value){const next=new Set(current);next.has(value)?next.delete(value):next.add(value);setter(next);}
  async function submit(event){event.preventDefault();setSaving(true);setError('');try{
    const payload={name:name.trim(),kind,productIds:[...selected],days:[...days],startTime,endTime,startsOn,endsOn:endsOn||null,active,benefitPerGuest:Number(benefit)};
    if(kind==='discount')payload.discountPriceCents=Math.round(Number(discountPrice)*100);
    const path=`/api/restaurants/${encodeURIComponent(slug)}/staff/promotions${promotion?`/${promotion.id}`:''}`;
    await requestJson(path,{method:promotion?'PATCH':'POST',body:JSON.stringify(payload)});await onSaved();onClose();
  }catch(saveError){setError(saveError.message);setSaving(false);}}
  return <div className="dialog-overlay" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget&&!saving)onClose();}}><form className="dialog-card promotion-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="promotion-editor-title" onSubmit={submit}>
    <button type="button" className="dialog-close" aria-label="Fechar" disabled={saving} onClick={onClose}>×</button><p className="eyebrow">OFERTAS DA CASA</p><h2 id="promotion-editor-title">{promotion?'Editar promoção':'Criar promoção'}</h2>
    <label className="field">Nome<input required maxLength="100" value={name} onChange={event=>setName(event.target.value)}/></label>
    <label className="field">Tipo<select value={kind} onChange={event=>{setKind(event.target.value);setSelected(new Set());}}><option value="discount">Preço especial</option><option value="festival_benefit">Benefício de festival</option></select></label>
    {kind==='festival_benefit'?<label className="field">Unidades por participante<input type="number" min="1" max="50" step="1" value={benefit} onChange={event=>setBenefit(event.target.value)}/></label>:<label className="field">Preço promocional em reais<input required type="number" min="0" step="0.01" value={discountPrice} onChange={event=>setDiscountPrice(event.target.value)}/></label>}
    <fieldset className="field promotion-product-picker"><legend>Produtos participantes</legend>{eligibleProducts.map(product=><label key={product.id}><input type="checkbox" checked={selected.has(product.id)} onChange={()=>toggle(setSelected,selected,product.id)}/>{product.name} · R$ {(product.price_cents/100).toFixed(2)}</label>)}{!eligibleProducts.length&&<p className="hint">Não há produtos compatíveis com este tipo de promoção.</p>}</fieldset>
    <fieldset className="field promotion-day-picker"><legend>Dias da semana <small>Deixe vazio para todos os dias.</small></legend>{dayNames.map((day,index)=><label key={day}><input type="checkbox" checked={days.has(index)} onChange={()=>toggle(setDays,days,index)}/>{day}</label>)}</fieldset>
    <div className="grid"><label className="field">A partir de<input required type="time" value={startTime} onChange={event=>setStartTime(event.target.value)}/></label><label className="field">Até<input required type="time" value={endTime} onChange={event=>setEndTime(event.target.value)}/></label><label className="field">Data inicial<input required type="date" value={startsOn} onChange={event=>setStartsOn(event.target.value)}/></label><label className="field">Data final (opcional)<input type="date" min={startsOn} value={endsOn} onChange={event=>setEndsOn(event.target.value)}/></label></div>
    <label className="field"><input type="checkbox" checked={active} onChange={event=>setActive(event.target.checked)}/> Promoção ativa</label>
    {error&&<p className="error-message" role="alert">{error}</p>}<div className="row-actions"><button type="button" className="button ghost" disabled={saving} onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={saving||selected.size===0}>{saving?'Salvando…':promotion?'Salvar promoção':'Criar promoção'}</button></div>
  </form></div>;
}
