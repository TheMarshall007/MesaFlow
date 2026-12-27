import CheckboxField from '../ui/CheckboxField.jsx';
import './promotion-management.css';
import DialogActions from '../ui/DialogActions.jsx';
import FeedbackMessage from '../ui/FeedbackMessage.jsx';
import SearchField from '../ui/SearchField.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import FormField from '../ui/FormField.jsx';
import ModalOverlay, {ModalCard} from '../ui/ModalOverlay.jsx';
import {useMemo,useState} from 'react';
import {requestJson} from '../../services/api.js';

const dayNames=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
const today=()=>new Date().toISOString().slice(0,10);
const money=cents=>`R$ ${(Number(cents)/100).toFixed(2)}`;

export default function PromotionEditorDialog({slug,promotion,products,onClose,onSaved}){
  const [name,setName]=useState(promotion?.name||''),[kind,setKind]=useState(promotion?.kind||'discount');
  const [selected,setSelected]=useState(()=>new Set((promotion?.productIds||[]).map(Number)));
  const [days,setDays]=useState(()=>new Set((promotion?.days||[]).map(Number)));
  const [benefit,setBenefit]=useState(String(promotion?.benefit_per_guest||2));
  const [prices,setPrices]=useState(()=>Object.fromEntries(Object.entries(promotion?.prices||{}).map(([id,value])=>[Number(id),value==null?'':String((Number(value)/100).toFixed(2))])));
  const [discountPrice,setDiscountPrice]=useState(()=>{const values=Object.values(promotion?.prices||{});return values.length&&values[0]!=null?(Number(values[0])/100).toFixed(2):'';});
  const [query,setQuery]=useState('');
  const [startTime,setStartTime]=useState(promotion?.start_time||'17:00'),[endTime,setEndTime]=useState(promotion?.end_time||'23:59');
  const [startsOn,setStartsOn]=useState(promotion?.starts_on||today()),[endsOn,setEndsOn]=useState(promotion?.ends_on||'');
  const [active,setActive]=useState(promotion?Boolean(promotion.active):true),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const eligibleProducts=useMemo(()=>products.filter(product=>product.kind==='menu'&&(kind==='discount'||product.festival_eligible)),[products,kind]);
  const selectedProducts=useMemo(()=>products.filter(product=>selected.has(Number(product.id))),[products,selected]);
  const filtered=useMemo(()=>eligibleProducts.filter(product=>`${product.name} ${product.description||''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())),[eligibleProducts,query]);
  function toggle(setter,current,value){const next=new Set(current);next.has(value)?next.delete(value):next.add(value);setter(next);}
  async function submit(event){event.preventDefault();setError('');
    if(!selectedProducts.length){setError('Adicione pelo menos um produto.');return;}
    if(kind==='discount'&&selectedProducts.some(product=>!Number.isInteger(Math.round(Number(discountPrice)*100))||Math.round(Number(discountPrice)*100)>=Number(product.price_cents))){setError('O preço promocional deve ser menor que o preço de cada produto selecionado.');return;}
    const festivalDiscountPrices=Object.fromEntries(selectedProducts.filter(product=>prices[product.id]!==undefined&&prices[product.id]!=='').map(product=>[product.id,Math.round(Number(prices[product.id])*100)]));
    if(kind==='festival_benefit'&&selectedProducts.some(product=>festivalDiscountPrices[product.id]!=null&&(!Number.isInteger(festivalDiscountPrices[product.id])||festivalDiscountPrices[product.id]<0||festivalDiscountPrices[product.id]>=Number(product.price_cents)))){setError('O preço para participante deve ser menor que o preço do produto. Deixe vazio para benefício grátis.');return;}
    setSaving(true);try{
      const payload={name:name.trim(),kind,productIds:[...selected],days:[...days],startTime,endTime,startsOn,endsOn:endsOn||null,active,benefitPerGuest:Number(benefit),festivalDiscountPrices};
      if(kind==='discount')payload.discountPriceCents=Math.round(Number(discountPrice)*100);
      const path=`/api/restaurants/${encodeURIComponent(slug)}/staff/promotions${promotion?`/${promotion.id}`:''}`;
      const result=await requestJson(path,{method:promotion?'PATCH':'POST',body:JSON.stringify(payload)});await onSaved(result);onClose();
    }catch(saveError){setError(saveError.message);setSaving(false);}}
  return <ModalOverlay onDismiss={()=>{if(!saving)onClose();}}><ModalCard as="form" className="dialog-card promotion-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="promotion-editor-title" onSubmit={submit}>
    <DialogHeader id="promotion-editor-title" title={promotion?'Editar promoção':'Criar promoção'} onClose={onClose} eyebrow="OFERTAS DA CASA" disabled={saving}/>
    <section className="promotion-editor-section"><h3>Identificação</h3>
      <FormField>Nome<input required maxLength="100" value={name} onChange={event=>setName(event.target.value)}/></FormField>
      <FormField>Tipo<select value={kind} onChange={event=>{setKind(event.target.value);setSelected(new Set());setPrices({});}}><option value="discount">Preço especial</option><option value="festival_benefit">Benefício de festival</option></select></FormField>
    </section>
    <section className="promotion-editor-section"><h3>Produtos e benefícios</h3>
      {kind==='festival_benefit'?<FormField>Unidades por participante<input required type="number" min="1" max="50" step="1" value={benefit} onChange={event=>setBenefit(event.target.value)}/><small>Quantidade de itens incluída por participante do festival.</small></FormField>:<FormField>Preço promocional em reais<input required type="number" min="0" step="0.01" value={discountPrice} onChange={event=>setDiscountPrice(event.target.value)}/><small>Este preço será aplicado a cada produto selecionado e deve ser inferior ao preço atual.</small></FormField>}
      <fieldset className="promotion-editor-fieldset"><legend>Produtos participantes · {selected.size} selecionado(s)</legend>
        <SearchField label="Buscar produto" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Nome ou descrição" autoComplete="off"/>
        <div className="promotion-editor-picker">{filtered.map(product=><CheckboxField key={product.id} label={product.name} description={money(product.price_cents)} checked={selected.has(Number(product.id))} onChange={()=>toggle(setSelected,selected,Number(product.id))}/>)}{!filtered.length&&<p className="hint">Nenhum produto elegível encontrado.</p>}</div>
      </fieldset>
      {kind==='festival_benefit'&&selectedProducts.length>0&&<fieldset className="promotion-editor-fieldset"><legend>Preço para participante · vazio = grátis</legend>
        {selectedProducts.map(product=><FormField key={product.id}>{product.name} · {money(product.price_cents)}<input aria-label={`Preço para participante: ${product.name}`} type="number" min="0" max={Math.max(0,Number(product.price_cents)-1)/100} step="0.01" placeholder="Grátis" value={prices[product.id]??''} onChange={event=>setPrices(current=>({...current,[product.id]:event.target.value}))}/></FormField>)}
      </fieldset>}
    </section>
    <section className="promotion-editor-section"><h3>Calendário</h3>
      <fieldset className="promotion-editor-fieldset"><legend>Dias da semana</legend><small>Sem seleção, vale para todos os dias.</small>
        <div className="promotion-editor-days">{dayNames.map((day,index)=><label key={day}><input type="checkbox" checked={days.has(index)} onChange={()=>toggle(setDays,days,index)}/>{day}</label>)}</div>
      </fieldset>
      <div className="promotion-editor-fields">
        <FormField>A partir de<input required type="time" value={startTime} onChange={event=>setStartTime(event.target.value)}/></FormField>
        <FormField>Até<input required type="time" value={endTime} onChange={event=>setEndTime(event.target.value)}/></FormField>
        <FormField>Data inicial<input required type="date" value={startsOn} onChange={event=>setStartsOn(event.target.value)}/></FormField>
        <FormField>Data final (opcional)<input type="date" min={startsOn} value={endsOn} onChange={event=>setEndsOn(event.target.value)}/></FormField>
      </div>
    </section>
    <section className="promotion-editor-section"><h3>Ativação</h3><CheckboxField label="Promoção ativa" description="A aplicação respeita o calendário definido." checked={active} onChange={event=>setActive(event.target.checked)}/></section>
    {error&&<FeedbackMessage>{error}</FeedbackMessage>}
    <DialogActions><button type="button" className="button ghost" disabled={saving} onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={saving||selected.size===0}>{saving?'Salvando…':promotion?'Salvar promoção':'Criar promoção'}</button></DialogActions>
  </ModalCard></ModalOverlay>;
}
