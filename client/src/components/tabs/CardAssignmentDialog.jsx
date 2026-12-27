import {useState} from 'react';
import ModalOverlay,{ModalCard} from '../ui/ModalOverlay.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import DialogActions from '../ui/DialogActions.jsx';
import FormField from '../ui/FormField.jsx';
import TableSelect from './TableSelect.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import {useNotifications} from '../ui/NotificationProvider.jsx';

export default function CardAssignmentDialog({tables,cards=[],onClose,onAssign}){
  const {notify}=useNotifications();
  const [tableId,setTableId]=useState(''),[cardId,setCardId]=useState('');
  const [busy,setBusy]=useState(false);
  const available=cards.filter(card=>card.active&&!card.assigned_tab_id&&!card.archived_at);
  async function submit(event){
    event.preventDefault();if(busy)return;
    const selects=event.currentTarget.querySelectorAll('select');
    if(!tables.some(table=>String(table.id)===tableId)){notify('Selecione uma mesa para entregar o cartão.',{type:'error'});selects[0]?.focus();return;}
    if(!available.some(card=>String(card.id)===cardId)){notify('Selecione um cartão físico disponível.',{type:'error'});selects[1]?.focus();return;}
    setBusy(true);
    try{await onAssign(Number(tableId),Number(cardId));onClose();}
    catch(e){notify(e.message||'Não foi possível vincular o cartão.',{type:'error'});}finally{setBusy(false);}
  }
  return <ModalOverlay onDismiss={()=>{if(!busy)onClose();}}><ModalCard as="form" className="dialog-card" aria-labelledby="card-assignment-title" noValidate onSubmit={submit}>
    <DialogHeader id="card-assignment-title" eyebrow="SALÃO" title="Entregar cartão" onClose={onClose} disabled={busy}/>
    <p className="subtle">Vincule o cartão físico que será entregue ao cliente. O QR do cartão dará acesso à comanda dele.</p>
    <TableSelect tables={tables} value={tableId} onChange={e=>setTableId(e.target.value)} placeholder="Selecione a mesa"/>
    {available.length?<FormField>Cartão físico disponível
      <select required value={cardId} onChange={e=>setCardId(e.target.value)}><option value="">Selecione o cartão</option>
        {available.map(card=><option key={card.id} value={card.id}>{card.label||card.code}{card.label&&card.label!==card.code?` · ${card.code}`:''}</option>)}
      </select></FormField>:<EmptyState>Nenhum cartão físico disponível.</EmptyState>}
    <DialogActions><button className="button primary" type="submit" disabled={busy}>{busy?'Entregando…':'Vincular e entregar'}</button></DialogActions>
  </ModalCard></ModalOverlay>;
}
