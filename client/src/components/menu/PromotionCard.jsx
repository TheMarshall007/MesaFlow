import StatusBadge from '../ui/StatusBadge.jsx';

export const promotionKindLabels={discount:'Preço especial',festival_benefit:'Benefício de festival'};
export const promotionStatusLabels={live:'Em vigor',scheduled:'Programada',paused:'Pausada',ended:'Encerrada',active:'Ativa'};
export const dayNames=['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'];
export const formatPromotionDate=value=>value?value.split('-').reverse().join('/'):'';
const price=value=>'R$ '+(Number(value)/100).toFixed(2);

export default function PromotionCard({promotion,products,onEdit,onToggle,busy}){
  const status=promotion.displayStatus||(promotion.active?'active':'paused');
  const participants=promotion.productIds.map(id=>({id,product:products.find(p=>Number(p.id)===Number(id))})).filter(item=>item.product);
  return <article className="promotion-card">
    <div className="promotion-card-heading">
      <span className="promotion-kind">{promotionKindLabels[promotion.kind]||promotion.kind}</span>
      <StatusBadge status={status==='live'?'ready':status==='scheduled'?'new':'closed'} label={promotionStatusLabels[status]}/>
    </div>
    <h3>{promotion.name}</h3>
    <p className="promotion-card-benefit">{promotion.kind==='festival_benefit'?promotion.benefit_per_guest+' unidades por participante':'Preço especial por produto'}</p>
    <div className="promotion-card-schedule">
      <span><strong>Dias</strong> {promotion.days?.length?promotion.days.map(day=>dayNames[day]).join(', '):'Todos os dias'}</span>
      <span><strong>Horário</strong> {promotion.start_time}–{promotion.end_time}</span>
      <span><strong>Vigência</strong> {formatPromotionDate(promotion.starts_on)}{promotion.ends_on?' até '+formatPromotionDate(promotion.ends_on):' · sem data final'}</span>
    </div>
    <details className="promotion-card-products">
      <summary>{participants.length} produto(s) participante(s)</summary>
      <ul>{participants.map(({id,product})=><li key={id}><span>{product.name}</span><strong>{promotion.prices?.[id]!=null?price(promotion.prices[id]):promotion.kind==='festival_benefit'?'Grátis':'Preço cadastrado'}</strong></li>)}</ul>
    </details>
    <div className="promotion-card-actions">
      <button type="button" className="button small ghost" onClick={onEdit}>Editar</button>
      <button type="button" className="button small ghost" disabled={busy} onClick={onToggle}>{promotion.active?'Pausar':'Ativar'}</button>
    </div>
  </article>;
}
