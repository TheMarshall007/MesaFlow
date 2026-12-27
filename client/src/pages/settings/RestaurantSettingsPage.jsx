import PaginatedScrollList from '../../components/ui/PaginatedScrollList.jsx';
import SettingsNavigation from '../../components/settings/SettingsNavigation.jsx';
import SettingsSection from '../../components/settings/SettingsSection.jsx';
import StaffRolesSettings from './StaffRolesSettings.jsx';
import ManagementPanel from '../../components/ui/ManagementPanel.jsx';
import OrderTimingSettings from '../../components/settings/OrderTimingSettings.jsx';
import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import FormField from '../../components/ui/FormField.jsx';
import CheckboxField from '../../components/ui/CheckboxField.jsx';
import BrandIdentityForm from '../../components/settings/BrandIdentityForm.jsx';
import HouseQrSettingsForm from '../../components/settings/HouseQrSettingsForm.jsx';
import TableQrRuleDialog from '../../components/settings/TableQrRuleDialog.jsx';
import CardRegistrationDialog from '../../components/settings/CardRegistrationDialog.jsx';
import CardQrDialog from '../../components/settings/CardQrDialog.jsx';
import {useModalActions} from '../../components/ui/ModalProvider.jsx';
import {useEffect,useMemo,useState} from 'react';
import {requestJson} from '../../services/api.js';
import {staffApiPath} from '../../hooks/team/useStaffState.js';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import '../../styles/table-operations.css';

const qrFields=[['show_menu','Exibir cardápio'],['show_prices','Exibir preços'],['show_items','Exibir itens'],['show_total','Exibir total'],['allow_orders','Aceitar pedidos'],['allow_calls','Permitir chamados']];

function Toggle({label,name,checked,onChange}){return <CheckboxField label={label} name={name} checked={Boolean(checked)} onChange={event=>onChange(event.target.checked)}/>;}

export default function RestaurantSettingsPage({slug,data,onRefresh,rolesOnly=false,initialSection,onDirtyChange}){
  const {notify}=useNotifications();
  const {confirm:confirmModal}=useModalActions();
  const [saving,setSaving]=useState(false);
  const [section,setSection]=useState(()=>rolesOnly?'roles':initialSection||'brand');
  const [dirty,setDirty]=useState({});
  const markDirty=key=>setDirty(current=>current[key]?current:{...current,[key]:true});
  const markSaved=key=>setDirty(current=>{if(!current[key])return current;const next={...current};delete next[key];return next;});
  const hasDirty=Object.keys(dirty).length>0;
  useEffect(()=>{onDirtyChange?.(hasDirty);return ()=>onDirtyChange?.(false);},[hasDirty,onDirtyChange]);

  const canManageCards=Boolean(data.currentUser.permissions?.manageTables);
  const initialQr=()=>Object.fromEntries(qrFields.map(([key])=>[key,Boolean(data.qrSettings?.[key])]));
  const [qr,setQr]=useState(initialQr),[qrMode,setQrMode]=useState(data.qrSettings?.qr_mode||'table');
  const [overrides,setOverrides]=useState(()=>Object.fromEntries(data.tables.filter(table=>table.qrOverride).map(table=>[table.id,{...table.qrOverride}])));
  const [brand,setBrand]=useState({name:data.restaurant.name,primaryColor:data.restaurant.primary_color||'#c9a66b',logoUrl:data.restaurant.logo_url||''});
  const [cardRegistration,setCardRegistration]=useState(false),[qrCard,setQrCard]=useState(null);
  const [ruleDialog,setRuleDialog]=useState(false),[cardCount,setCardCount]=useState('10'),[cardPrefix,setCardPrefix]=useState('Cartão');
  const availableRuleTables=useMemo(()=>data.tables.filter(table=>!table.qrOverride),[data.tables]);
  const grouping=data.kitchenGrouping||{eligibleProductIds:[],recommendations:[]};
  async function saveQr(event){event.preventDefault();setSaving(true);try{await requestJson(staffApiPath(slug,'/qr-settings'),{method:'PATCH',body:JSON.stringify({...qr,qrMode})});markSaved('qr');notify('Padrão de QR atualizado.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  async function saveBrand(event){event.preventDefault();setSaving(true);try{await requestJson(staffApiPath(slug,'/brand'),{method:'PATCH',body:JSON.stringify(brand)});markSaved('brand');notify('Identidade do restaurante atualizada.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  async function saveOverride(event,tableId){event.preventDefault();if(!tableId)return;const values=new FormData(event.currentTarget),payload={tableId};for(const [key] of qrFields)payload[key]=values.has(key)||!event.currentTarget.querySelector(`[name="${key}"]`)&&Boolean(qr[key]);const editing=Boolean(event.currentTarget.querySelector('[name="show_menu"]'));setSaving(true);try{await requestJson(staffApiPath(slug,'/qr-settings'),{method:'PATCH',body:JSON.stringify(payload)});markSaved('tables');markSaved('table-'+tableId);notify(editing?'Exceção aplicada até encerrar as comandas da ocupação.':'Regra específica adicionada.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  async function createTableRule(tableId,values){
    setSaving(true);
    try{
      await requestJson(staffApiPath(slug,'/qr-settings'),{method:'PATCH',body:JSON.stringify({tableId,...values})});
      setRuleDialog(false);notify('Regra específica adicionada.');await onRefresh();
    }catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}
  }
  async function resetOverride(table){if(!(await confirmModal(`Remover a regra específica da Mesa ${table.number}? A mesa voltará a usar o padrão da casa.`)))return;setSaving(true);try{await requestJson(staffApiPath(slug,'/qr-settings'),{method:'PATCH',body:JSON.stringify({resetTableId:table.id})});markSaved('tables');markSaved('table-'+table.id);notify('Mesa voltou a usar o padrão da casa.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  async function createCards(event){event.preventDefault();setSaving(true);try{const result=await requestJson(staffApiPath(slug,'/cards'),{method:'POST',body:JSON.stringify({count:Number(cardCount),prefix:cardPrefix})});setCardRegistration(false);markSaved('cards');notify(`${result.count} cartões cadastrados.`);await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  async function toggleCard(card){setSaving(true);try{await requestJson(staffApiPath(slug,`/cards/${card.id}/active`),{method:'PATCH',body:JSON.stringify({active:!Boolean(card.active)})});await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  async function archiveCard(card){if(!(await confirmModal(`Arquivar o cartão ${card.code}? O QR será invalidado.`)))return;setSaving(true);try{await requestJson(staffApiPath(slug,`/cards/${card.id}`),{method:'DELETE'});notify('Cartão arquivado.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  async function decideRecommendation(recommendation,decision){setSaving(true);try{await requestJson(staffApiPath(slug,`/kitchen-grouping/recommendations/${recommendation.id}`),{method:'PATCH',body:JSON.stringify({decision})});notify(decision==='approved'?'Recomendação aprovada.':'Recomendação recusada.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  async function toggleGroupable(product,enabled){setSaving(true);try{await requestJson(staffApiPath(slug,`/kitchen-grouping/products/${product.id}`),{method:'PATCH',body:JSON.stringify({enabled})});await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  return <ManagementPanel type="settings" className="settings-page" eyebrow="GERÊNCIA" title="Configurações" description="Ajuste o QR, regras por mesa, agrupamento e identidade da casa.">
    <div className="settings-layout">
      <div className="settings-nav-column"><SettingsNavigation section={section} onSelect={setSection} rolesOnly={rolesOnly} canManageTeam={Boolean(data.currentUser.permissions?.manageTeam)} showGrouping={Boolean(data.kitchenGrouping?.eligibleProductIds)}/></div>
      <div className="settings-content">
      <SettingsSection section="roles" active={section==='roles'}>{data.currentUser.permissions?.manageTeam&&<StaffRolesSettings slug={slug} data={data} onRefresh={onRefresh}/>}</SettingsSection>
      <SettingsSection section="timing" active={section==='timing'} onEdit={markDirty}><OrderTimingSettings slug={slug} settings={data.orderTiming} onRefresh={async()=>{markSaved('timing');await onRefresh();}}/></SettingsSection>
      <SettingsSection section="qr" active={section==='qr'} onEdit={markDirty}><ManagementPanel type="settingsQr" heading="h3" className="settings-section" id="settings-qr" eyebrow={"ACESSO POR QR"} title={"Padrão da casa"}><HouseQrSettingsForm mode={qrMode} onModeChange={setQrMode} values={qr} onChange={setQr} onSubmit={saveQr} saving={saving}/></ManagementPanel></SettingsSection>
      <SettingsSection section="tables" active={section==='tables'} onEdit={markDirty}><ManagementPanel type="settingsTables" heading="h3" className="settings-section" id="settings-table-overrides" eyebrow={"EXCEÇÕES POR MESA"} title={"Regras específicas"} actions={availableRuleTables.length>0&&<button type="button" className="button primary" onClick={()=>setRuleDialog(true)}>Adicionar regra</button>}>
      {ruleDialog&&<TableQrRuleDialog tables={availableRuleTables} defaults={initialQr()} fields={qrFields} saving={saving} onClose={()=>setRuleDialog(false)} onSave={createTableRule}/>}{data.tables.filter(table=>table.qrOverride).length?data.tables.filter(table=>table.qrOverride).map(table=><article className="settings-table panel" key={table.id}><div className="panel-head"><div><p className="eyebrow">QR · MESA {table.number}</p><h3>Mesa {table.number} · {table.area}</h3><p className="subtle">Regra específica ativa até encerrar a ocupação.</p></div></div><form data-dirty-key={'table-'+table.id} className="qr-option-list" onSubmit={event=>saveOverride(event,table.id)}>{qrFields.map(([key,label])=><Toggle key={key} name={key} label={label} checked={Boolean(overrides[table.id]?.[key])} onChange={value=>setOverrides(current=>({...current,[table.id]:{...current[table.id],[key]:value}}))}/>)}<div className="row-actions"><button className="button small primary" disabled={saving}>Aplicar até encerrar</button><button className="button small ghost" type="button" disabled={saving} onClick={()=>resetOverride(table)}>Usar padrão da casa</button></div></form></article>):<EmptyState>Nenhuma regra específica cadastrada.</EmptyState>}</ManagementPanel></SettingsSection>
      <SettingsSection section="cards" active={section==='cards'} onEdit={markDirty}><ManagementPanel type="settingsCards" heading="h3" className="card-management" id="settings-cards" eyebrow={"QR INDIVIDUAL"} title={"Cartões físicos"} description={"Cadastre cartões, consulte seus QR e acompanhe as atribuições às mesas."}>{canManageCards&&<div className="row-actions settings-actions"><button type="button" className="button primary" onClick={()=>setCardRegistration(true)}>Cadastrar cartões</button></div>}
      {cardRegistration&&<CardRegistrationDialog count={cardCount} prefix={cardPrefix} onCountChange={setCardCount} onPrefixChange={setCardPrefix} onSubmit={createCards} onClose={()=>setCardRegistration(false)} saving={saving}/>}
      {qrCard&&<CardQrDialog card={qrCard} src={staffApiPath(slug,`/cards/${qrCard.id}/qr.svg`)} onClose={()=>setQrCard(null)}/>}<PaginatedScrollList items={data.cards||[]} label="Cartões físicos" empty="Nenhum cartão cadastrado." renderItem={card=><article className="row" key={card.id}><div className="row-main"><div className="row-title">{card.label||card.code} · {card.code} <StatusBadge status={!card.active?'closed':card.assigned_tab_id?'claimed':'ready'} label={!card.active?'Inativo':card.assigned_tab_id?'Em uso':'Disponível'}/></div>{Boolean(card.assigned_tab_id)&&<div className="row-sub">Mesa {card.table_number} · Comanda {card.tab_code}</div>}</div><div className="row-actions">{canManageCards&&Boolean(card.active)&&<button type="button" className="button small ghost" onClick={()=>setQrCard(card)}>Ver QR</button>}{canManageCards&&<button className="button small ghost" disabled={saving} onClick={()=>toggleCard(card)}>{card.active?'Desativar':'Ativar'}</button>}{canManageCards&&!card.active&&!card.assigned_tab_id&&<button className="button small danger" disabled={saving} onClick={()=>archiveCard(card)}>Excluir</button>}</div></article>}/></ManagementPanel></SettingsSection>
      <SettingsSection section="grouping" active={section==='grouping'} onEdit={markDirty}>{grouping.eligibleProductIds&&<ManagementPanel type="settingsGrouping" heading="h3" className="settings-section kitchen-grouping-settings" id="settings-kitchen-grouping" eyebrow={"PRODUÇÃO"} title={"Agrupamento da cozinha"} description={"Escolha os produtos que podem ser preparados em lote. A operação pode ligar ou desligar a visualização compartilhada no Kanban."}><PaginatedScrollList items={data.products.filter(product=>product.kind==='menu')} label="Produtos para agrupamento" empty="Nenhum produto de cardápio disponível." renderItem={product=>{const enabled=grouping.eligibleProductIds.includes(product.id);return <article className="row kitchen-grouping-product" key={product.id}><div className="row-main"><div className="row-title">{product.name} <StatusBadge status={enabled?'ready':'closed'} label={enabled?'Agrupável':'Individual'}/></div><div className="row-sub">Mesmo produto e opções iguais podem ser preparados juntos.</div></div><div className="row-actions"><button type="button" className={`button small ${enabled?'ghost':'primary'}`} disabled={saving} onClick={()=>toggleGroupable(product,!enabled)}>{enabled?'Desabilitar agrupamento':'Habilitar agrupamento'}</button></div></article>}}/><h3 className="kitchen-grouping-subheading">Recomendações da cozinha</h3><PaginatedScrollList items={grouping.recommendations||[]} label="Recomendações da cozinha" empty="Nenhuma recomendação pendente." renderItem={recommendation=><article className="row kitchen-grouping-recommendation" key={recommendation.id}><div className="row-main"><div className="row-title">{recommendation.requestedEnabled?'Habilitar':'Desabilitar'}: {recommendation.productName}</div><div className="row-sub">Sugerido por {recommendation.requestedByName} · {recommendation.reason||'Sem justificativa.'}</div></div><div className="row-actions"><button className="button small primary" disabled={saving} onClick={()=>decideRecommendation(recommendation,'approved')}>Aprovar</button><button className="button small ghost" disabled={saving} onClick={()=>decideRecommendation(recommendation,'rejected')}>Rejeitar</button></div></article>}/></ManagementPanel>}</SettingsSection>
      <SettingsSection section="brand" active={section==='brand'} onEdit={markDirty}><ManagementPanel type="settingsBrand" heading="h3" className="settings-section" id="settings-brand" eyebrow={"WHITE LABEL"} title={"Marca do restaurante"} description={"A cor de destaque se aplica a títulos, botões e realces no cliente e na equipe após salvar."}><BrandIdentityForm brand={brand} onChange={setBrand} onSubmit={saveBrand} saving={saving}/></ManagementPanel></SettingsSection>
      </div>
    </div>
  </ManagementPanel>;
}
