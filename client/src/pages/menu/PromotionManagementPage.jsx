import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import PanelHeader from '../../components/ui/PanelHeader.jsx';
import SearchField from '../../components/ui/SearchField.jsx';
import FormField from '../../components/ui/FormField.jsx';
import {useEffect,useState} from 'react';
import EmptyState from '../../components/ui/EmptyState.jsx';
import PromotionEditorDialog from '../../components/menu/PromotionEditorDialog.jsx';
import PromotionCard,{promotionKindLabels,promotionStatusLabels} from '../../components/menu/PromotionCard.jsx';
import {requestJson} from '../../services/api.js';
import '../../components/menu/promotion-management.css';

const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
export default function PromotionManagementPage({slug,data,onRefresh}){
  const {notify}=useNotifications();
  const [editing,setEditing]=useState(null),[view,setView]=useState('cards'),[query,setQuery]=useState('');
  const [kind,setKind]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(null);
  const promotions=data.promotions||[],products=data.products||[];
  useEffect(()=>{
    const timer=setInterval(()=>{if(!document.hidden)Promise.resolve(onRefresh()).catch(()=>{});},60000);
    return ()=>clearInterval(timer);
  },[onRefresh]);
  const filtered=promotions.filter(p=>normalize(p.name).includes(normalize(query.trim()))&&(!kind||p.kind===kind)&&(!status||(p.displayStatus||(p.active?'active':'paused'))===status));
  async function toggle(promotion){
    if(busy!==null)return;
    setBusy(promotion.id);
    try{await requestJson('/api/restaurants/'+encodeURIComponent(slug)+'/staff/promotions/'+promotion.id+'/toggle',{method:'PATCH'});await onRefresh();notify(promotion.active?'Promoção pausada.':'Promoção ativada.');}
    catch(error){notify(error.message,{type:'error'});}finally{setBusy(null);}
  }
  return <section className="panel promotion-management">
    <PanelHeader><div><p className="eyebrow">OFERTAS DA CASA</p><h2>Promoções</h2><p className="subtle">Gerencie benefícios e preços especiais por produto e período.</p></div>
      <button type="button" className="button primary" onClick={()=>setEditing({})}>Criar promoção</button>
    </PanelHeader>
    <div className="promotion-toolbar">
      <SearchField label="Buscar promoção" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Nome da promoção"/>
      <FormField>Tipo<select value={kind} onChange={event=>setKind(event.target.value)}><option value="">Todos</option>{Object.entries(promotionKindLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></FormField>
      <FormField>Situação<select value={status} onChange={event=>setStatus(event.target.value)}><option value="">Todas</option>{Object.entries(promotionStatusLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></FormField>
      <div className="promotion-view" role="group" aria-label="Visualização"><button type="button" className="button small ghost" aria-pressed={view==='cards'} onClick={()=>setView('cards')}>Cards</button><button type="button" className="button small ghost" aria-pressed={view==='list'} onClick={()=>setView('list')}>Lista</button></div>
    </div>
    <p className="promotion-count">{filtered.length} de {promotions.length} promoções</p>
    {filtered.length?<div className={'promotion-cards is-'+view}>{filtered.map(p=><PromotionCard key={p.id} promotion={p} products={products} onEdit={()=>setEditing(p)} onToggle={()=>toggle(p)} busy={busy!==null}/>)}</div>:<EmptyState>{promotions.length?'Nenhuma promoção encontrada com estes filtros.':'Nenhuma promoção cadastrada.'}</EmptyState>}
    {editing&&<PromotionEditorDialog slug={slug} promotion={editing.id?editing:null} products={products} onClose={()=>setEditing(null)} onSaved={onRefresh}/>}
  </section>;
}
