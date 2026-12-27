import {useState} from 'react';
import ModalOverlay,{ModalCard} from '../ui/ModalOverlay.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import DialogActions from '../ui/DialogActions.jsx';
import FormField from '../ui/FormField.jsx';
import TableSelect from './TableSelect.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import FeedbackMessage from '../ui/FeedbackMessage.jsx';

export default function TabSelectionDialog({tables,tabs,cards=[],qrMode,canOpen,onClose,onView,onCreate}){
  const initial=tables.find(table=>tabs.some(tab=>Number(tab.table_id)===Number(table.id)))||tables[0];
  const [tableId,setTableId]=useState(initial?.id||''),[tabId,setTabId]=useState(''),[cardId,setCardId]=useState('');
  const [mode,setMode]=useState(()=>tabs.some(tab=>Number(tab.table_id)===Number(initial?.id))?'view':canOpen?'create':'view');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const availableTabs=tabs.filter(tab=>tab.status==='open'&&Number(tab.table_id)===Number(tableId));
  const availableCards=cards.filter(card=>card.active&&!card.assigned_tab_id&&!card.archived_at);
  const selected=availableTabs.find(tab=>String(tab.id)===String(tabId));
  async function submit(event){
    event.preventDefault();if(busy||!tableId)return;
    if(mode==='view'){if(selected)onView(selected);return;}
    if(!canOpen||(qrMode==='cards'&&!cardId))return;
    setBusy(true);setError('');
    try{await onCreate(Number(tableId),cardId?Number(cardId):null);onClose();}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <ModalOverlay onDismiss={()=>{if(!busy)onClose();}}><ModalCard as="form" className="dialog-card tab-selection-dialog" aria-labelledby="tab-selection-title" onSubmit={submit}>
    <DialogHeader id="tab-selection-title" eyebrow="SALÃO" title="Mesas e comandas" onClose={onClose} disabled={busy}/>
    <p className="subtle">Selecione uma mesa para consultar suas comandas abertas.</p>
    <TableSelect tables={tables} value={tableId} onChange={e=>{setTableId(e.target.value);setTabId('');setError('');}} placeholder="Selecione a mesa"/>
    {canOpen&&<div className="tab-selection-modes" aria-label="Ação da comanda">
      <button type="button" className={'button '+(mode==='view'?'primary':'ghost')} aria-pressed={mode==='view'} onClick={()=>{setMode('view');setError('');}}>Comandas abertas</button>
      <button type="button" className={'button '+(mode==='create'?'primary':'ghost')} aria-pressed={mode==='create'} onClick={()=>{setMode('create');setError('');}}>{qrMode==='cards'?'Vincular cartão':'Abrir nova comanda'}</button>
    </div>}
    {mode==='view'&&(availableTabs.length?<FormField>Comanda aberta
      <select required value={tabId} onChange={e=>setTabId(e.target.value)}><option value="">Selecione a comanda</option>
        {availableTabs.map(tab=><option key={tab.id} value={tab.id}>{tab.code}{tab.label&&tab.label!==tab.code?` · ${tab.label}`:''}</option>)}
      </select></FormField>:<EmptyState>Esta mesa não tem comandas abertas.</EmptyState>)}
    {mode==='create'&&qrMode==='cards'&&(availableCards.length?<FormField>Cartão físico disponível
      <select required value={cardId} onChange={e=>setCardId(e.target.value)}><option value="">Selecione o cartão</option>
        {availableCards.map(card=><option key={card.id} value={card.id}>{card.label||card.code}{card.label&&card.label!==card.code?` · ${card.code}`:''}</option>)}
      </select></FormField>:<EmptyState>Nenhum cartão físico disponível.</EmptyState>)}
    {mode==='create'&&qrMode!=='cards'&&<p className="subtle">Uma nova comanda será aberta para o QR fixo da mesa.</p>}
    {error&&<FeedbackMessage>{error}</FeedbackMessage>}
    <DialogActions><button className="button primary" type="submit" disabled={busy||!tableId||(mode==='view'?!selected:qrMode==='cards'&&!cardId)}>
      {busy?'Abrindo…':mode==='view'?'Ver comanda':qrMode==='cards'?'Vincular cartão':'Abrir comanda'}
    </button></DialogActions>
  </ModalCard></ModalOverlay>;
}
