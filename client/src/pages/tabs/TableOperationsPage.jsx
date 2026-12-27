import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import CardAssignmentDialog from '../../components/tabs/CardAssignmentDialog.jsx';
import TableCard from '../../components/tabs/TableCard.jsx';
import SearchField from '../../components/ui/SearchField.jsx';

import {tabItemTotal} from '../../services/orders/order-pricing.js';
import PanelHeader from '../../components/ui/PanelHeader.jsx';
import TabDetailsDialog from '../../components/tabs/TabDetailsDialog.jsx';
import {useModalActions} from '../../components/ui/ModalProvider.jsx';
﻿import {useState} from 'react';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import {requestJson} from '../../services/api.js';
import {staffApiPath} from '../../hooks/team/useStaffState.js';
import CloseTabReviewDialog from '../../components/tabs/CloseTabReviewDialog.jsx';
import TabTransferDialog from '../../components/tabs/TabTransferDialog.jsx';
import CombinedChargeDialog from '../../components/tabs/CombinedChargeDialog.jsx';
import StaffOrderComposerDialog from '../../components/service/StaffOrderComposerDialog.jsx';

import '../../styles/table-operations.css';

export default function TableOperationsPage({slug,data,onRefresh,onSettings=()=>{}}){
  const {notify}=useNotifications();
  const {confirm:confirmModal,prompt:promptModal}=useModalActions();
  const permissions=data.currentUser.permissions||{};
  const [saving,setSaving]=useState(false),[modal,setModal]=useState(null),[historyQuery,setHistoryQuery]=useState('');
  const setNotice=message=>{if(message)notify(message);};
  const openTabs=data.tabs.filter(tab=>tab.status==='open');
  const closedTabs=data.tabs.filter(tab=>tab.status==='closed').filter(tab=>`mesa ${tab.table_number} ${tab.code} ${tab.label||''}`.toLocaleLowerCase('pt-BR').includes(historyQuery.trim().toLocaleLowerCase('pt-BR')));
  async function addTable(){const number=Number(await promptModal('Informe o número da nova mesa.',{label:'Número da mesa',type:'number',min:1}));if(!Number.isInteger(number)||number<1)return;setSaving(true);try{await requestJson(staffApiPath(slug,'/tables'),{method:'POST',body:JSON.stringify({number})});setNotice(`Mesa ${number} adicionada.`);await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  async function reopen(tab){if(!(await confirmModal(`Reabrir a comanda ${tab.code}?`)))return;setSaving(true);try{await requestJson(staffApiPath(slug,'/tab'),{method:'PATCH',body:JSON.stringify({id:tab.id,status:'open'})});setNotice('Comanda reaberta.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}finally{setSaving(false);}}
  async function modalDone(message){setModal(null);setNotice(message);await onRefresh();}
  async function assignCard(tableId,cardId){
    await requestJson(staffApiPath(slug,'/cards/assign'),{method:'POST',body:JSON.stringify({tableId,cardIds:[cardId]})});
    setNotice('Cartão vinculado à mesa.');
    try{await onRefresh();}catch{setNotice('Cartão vinculado. Atualize a página para consultar.');}
  }
  const details=tab=>setModal({kind:'details',tab});
  return <div className="table-operations"><section className="panel"><PanelHeader><div><p className="eyebrow">SALÃO</p><h2>Mesas e comandas</h2></div><div className="row-actions">{permissions.openTabs&&data.qrSettings?.qr_mode==='cards'&&<button type="button" className="button primary salon-header-action" disabled={!data.tables.length} onClick={()=>setModal({kind:'assign'})}>Entregar cartão</button>}{permissions.manageTables&&<button type="button" className="button salon-header-action" onClick={addTable} disabled={saving}>+ Adicionar mesa</button>}{permissions.manageSettings&&<button type="button" className="button ghost salon-header-action" onClick={onSettings}>Configurações de QR</button>}</div></PanelHeader>{data.tables.length?<div className="table-list">{data.tables.map(table=><TableCard key={table.id} table={table} tabs={openTabs.filter(tab=>tab.table_id===table.id)} slug={slug} qrMode={data.qrSettings?.qr_mode} permissions={permissions} onOrder={tab=>setModal({kind:'order',tab})} onTransfer={tab=>setModal({kind:'transfer',tab})} onCloseTab={tab=>setModal({kind:'close',tab})} onCombine={tab=>setModal({kind:'combine',tab})} onDetails={details} onSettings={onSettings}/>)}</div>:<EmptyState>Não há mesas ativas para mostrar.</EmptyState>}</section>{permissions.viewClosedTabs&&<section className="panel"><h2>Histórico de comandas</h2><SearchField fieldClassName="tab-history-filter" label="Filtrar por mesa, código ou nome" value={historyQuery} onChange={event=>setHistoryQuery(event.target.value)} placeholder="Ex.: mesa 4" autoComplete="off"/>{closedTabs.length?closedTabs.map(tab=><article className="row tab-history-row" key={tab.id}><div className="row-main"><div className="row-title">Mesa {tab.table_number} · {tab.label||tab.code} <StatusBadge status={tab.status}/></div><div className="row-sub">{tab.code} · Aberta {new Date(`${tab.opened_at.replace(' ','T')}Z`).toLocaleString('pt-BR')}{tab.closed_at?` · Encerrada ${new Date(`${tab.closed_at.replace(' ','T')}Z`).toLocaleString('pt-BR')}`:''}</div></div><div className="row-actions"><button className="button small ghost" onClick={()=>details(tab)}>Ver comanda</button>{permissions.finalizeTabs&&<button className="button small ghost" disabled={saving} onClick={()=>reopen(tab)}>Reabrir</button>}</div></article>):<EmptyState>{historyQuery?'Nenhuma comanda corresponde ao filtro.':'Nenhuma comanda encerrada.'}</EmptyState>}</section>}{modal?.kind==='assign'&&<CardAssignmentDialog tables={data.tables} cards={data.cards||[]} onClose={()=>setModal(null)} onAssign={assignCard}/ >}{modal?.kind==='details'&&<TabDetailsDialog priceItem={tabItemTotal} tab={modal.tab} orders={data.orders} onClose={()=>setModal(null)}/ >}{modal?.kind==='order'&&<StaffOrderComposerDialog slug={slug} tab={modal.tab} data={data} onClose={()=>setModal(null)} onSent={()=>modalDone('Pedido enviado · cozinha.')}/ >}{modal?.kind==='close'&&<CloseTabReviewDialog slug={slug} tab={modal.tab} orders={data.orders} permissions={permissions} onClose={()=>setModal(null)} onClosed={modalDone}/ >}{modal?.kind==='transfer'&&<TabTransferDialog slug={slug} tab={modal.tab} tables={data.tables} onClose={()=>setModal(null)} onTransferred={()=>modalDone('Comanda transferida.')}/ >}{modal?.kind==='combine'&&<CombinedChargeDialog slug={slug} tab={modal.tab} tabs={data.tabs} canFinalize={Boolean(permissions.finalizeTabs)} onClose={()=>setModal(null)} onFinalized={modalDone}/ >}</div>;
}
