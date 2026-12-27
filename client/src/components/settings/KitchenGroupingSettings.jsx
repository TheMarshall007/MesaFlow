import {useState} from 'react';
import ManagementPanel from '../ui/ManagementPanel.jsx';
import StatusBadge from '../ui/StatusBadge.jsx';
import PaginatedScrollList from '../ui/PaginatedScrollList.jsx';
import FilterToolbar from '../ui/FilterToolbar.jsx';
import FilterField from '../ui/FilterField.jsx';
import './kitchen-grouping-settings.css';

const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export default function KitchenGroupingSettings({products,grouping,saving,onToggle,onDecision}){
  const [query,setQuery]=useState(''),[filter,setFilter]=useState('all');
  const eligible=new Set(grouping.eligibleProductIds||[]);
  const recommendations=grouping.recommendations||[];
  const visible=products.filter(product=>product.kind==='menu'&&normalize(product.name).includes(normalize(query))&&(filter==='all'||eligible.has(product.id)===(filter==='grouped')));
  return <ManagementPanel type="settingsGrouping" heading="h3" className="settings-section kitchen-grouping-settings" id="settings-kitchen-grouping" eyebrow="PRODUÇÃO" title="Agrupamento da cozinha" description="Defina quais produtos podem ser preparados juntos e revise as propostas da cozinha.">
    <section className="grouping-recommendations" aria-labelledby="grouping-recommendations-title">
      <div className="grouping-section-heading"><div><h4 id="grouping-recommendations-title">Propostas da cozinha</h4><p className="subtle">Revise as sugestões antes de alterar a configuração.</p></div>
        <StatusBadge status={recommendations.length?'ready':'neutral'} label={recommendations.length+' pendente(s)'}/>
      </div>
      <PaginatedScrollList items={recommendations} label="Propostas da cozinha" empty="Nenhuma proposta pendente." renderItem={recommendation=><article className="row grouping-record" key={recommendation.id}>
        <div className="row-main"><div className="row-title">{recommendation.productName} <StatusBadge status="new" label={recommendation.requestedEnabled?'Habilitar':'Desabilitar'}/></div>
          <div className="row-sub">Proposto por {recommendation.requestedByName}</div>
          <p className="grouping-reason">{recommendation.reason||'Sem justificativa.'}</p>
        </div>
        <div className="row-actions"><button type="button" className="button small primary" disabled={saving} onClick={()=>onDecision(recommendation,'approved')}>Aprovar</button><button type="button" className="button small ghost" disabled={saving} onClick={()=>onDecision(recommendation,'rejected')}>Rejeitar</button></div>
      </article>}/>
    </section>
    <section className="grouping-products" aria-labelledby="grouping-products-title">
      <div className="grouping-section-heading"><div><h4 id="grouping-products-title">Produtos do cardápio</h4><p className="subtle">Produtos com as mesmas opções podem formar um lote.</p></div></div>
      <FilterToolbar label="Filtros de agrupamento">
        <FilterField label="Buscar produto"><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Nome do produto"/></FilterField>
        <FilterField label="Agrupamento"><select value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">Todos</option><option value="grouped">Agrupáveis</option><option value="individual">Individuais</option></select></FilterField>
      </FilterToolbar>
      <PaginatedScrollList items={visible} label="Produtos para agrupamento" empty="Nenhum produto encontrado." renderItem={product=>{
        const enabled=eligible.has(product.id);
        return <article className="row grouping-record" key={product.id}><div className="row-main"><div className="row-title">{product.name} <StatusBadge status={enabled?'ready':'neutral'} label={enabled?'Agrupável':'Individual'}/></div></div>
          <div className="row-actions"><button type="button" className={'button small '+(enabled?'ghost':'primary')} disabled={saving} onClick={()=>onToggle(product,!enabled)}>{enabled?'Desabilitar agrupamento':'Habilitar agrupamento'}</button></div>
        </article>;
      }}/>
    </section>
  </ManagementPanel>;
}
