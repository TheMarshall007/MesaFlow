import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import FeedbackMessage from '../../components/ui/FeedbackMessage.jsx';
import PanelHeader from '../../components/ui/PanelHeader.jsx';
import {useState} from 'react';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import PromotionEditorDialog from '../../components/menu/PromotionEditorDialog.jsx';
import {requestJson} from '../../services/api.js';

const dayNames=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];

export default function PromotionManagementPage({slug,data,onRefresh}){
  const {notify}=useNotifications();
  const [editing,setEditing]=useState(null);
  async function toggle(promotion){try{await requestJson(`/api/restaurants/${encodeURIComponent(slug)}/staff/promotions/${promotion.id}/toggle`,{method:'PATCH'});await onRefresh();}catch(error){notify(error.message,{type:'error'});}}
  return <section className="panel promotions-panel"><PanelHeader><div><p className="eyebrow">OFERTAS DA CASA</p><h2>Promoções</h2><p className="subtle">Gerencie benefícios e preços especiais por produto e período.</p></div><button type="button" className="button small primary" onClick={()=>setEditing({})}>Criar promoção</button></PanelHeader><div className="rows">{data.promotions.length?data.promotions.map(promotion=><article className="row promotion-row" key={promotion.id}><div className="row-main"><div className="row-title">{promotion.name} <StatusBadge status={promotion.active?'ready':'closed'} label={promotion.active?'Ativa':'Pausada'}/></div><div className="row-sub">{promotion.kind==='festival_benefit'?`${promotion.benefit_per_guest} por participante`:'Preço especial'} · {promotion.days.length?promotion.days.map(day=>dayNames[day]).join(', '):'Todos os dias'} · {promotion.start_time}–{promotion.end_time}</div><div className="row-sub">Vigência: {promotion.starts_on}{promotion.ends_on?` até ${promotion.ends_on}`:' · sem data final'}</div><div className="row-sub">Produtos: {promotion.productIds.map(id=>{const product=data.products.find(item=>Number(item.id)===Number(id));if(!product)return null;const price=promotion.prices?.[id];return `${product.name}${price!=null?` (${Number(price)===0?'grátis':`R$ ${(Number(price)/100).toFixed(2)}`})`:''}`;}).filter(Boolean).join(', ')}</div></div><div className="row-actions"><button type="button" className="button small ghost" onClick={()=>setEditing(promotion)}>Editar</button><button type="button" className={`button small ${promotion.active?'ghost':''}`} onClick={()=>toggle(promotion)}>{promotion.active?'Pausar':'Ativar'}</button></div></article>):<EmptyState>Nenhuma promoção cadastrada.</EmptyState>}</div>{editing&&<PromotionEditorDialog slug={slug} promotion={editing.id?editing:null} products={data.products} onClose={()=>setEditing(null)} onSaved={onRefresh}/>}</section>;
}
