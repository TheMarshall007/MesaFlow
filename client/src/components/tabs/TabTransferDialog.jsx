import TableSelect from './TableSelect.jsx';
import DialogActions from '../ui/DialogActions.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import FeedbackMessage from '../ui/FeedbackMessage.jsx';
import FormField from '../ui/FormField.jsx';
import ModalOverlay, {ModalCard} from '../ui/ModalOverlay.jsx';
import {useState} from 'react';
import {requestJson} from '../../services/api.js';
import {staffApiPath} from '../../hooks/team/useStaffState.js';

export default function TabTransferDialog({slug,tab,tables,onClose,onTransferred}){
  const [tableId,setTableId]=useState(''),[confirmOccupied,setConfirmOccupied]=useState(false),[occupied,setOccupied]=useState([]),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const destinations=tables.filter(table=>table.id!==tab.table_id);
  async function transfer(event){event.preventDefault();setBusy(true);setError('');try{await requestJson(staffApiPath(slug,'/transfer-tab'),{method:'POST',body:JSON.stringify({tabId:tab.id,tableId:Number(tableId),confirmOccupied})});await onTransferred();}catch(transferError){if(transferError.status===409&&transferError.data?.occupied){setOccupied(transferError.data.occupied);setConfirmOccupied(true);setError('A mesa tem comandas abertas. Confirme se quer transferir sem juntar as comandas.');}else setError(transferError.message);}finally{setBusy(false);}}
  return <ModalOverlay onDismiss={()=>{if(!busy)onClose();}}><ModalCard as="form" className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="transfer-tab-title" onSubmit={transfer}><DialogHeader id="transfer-tab-title" title="Transferir comanda" onClose={onClose} eyebrow={`MESA ${tab.table_number} · ${tab.code}`} disabled={busy}/><TableSelect label="Mesa de destino" tables={destinations} value={tableId} onChange={event=>{setTableId(event.target.value);setConfirmOccupied(false);setOccupied([]);setError('');}} placeholder="Selecione uma mesa"/>{confirmOccupied&&<div className="panel"><p>As comandas abaixo permanecerão separadas:</p>{occupied.map(item=><p key={item.id}>{item.code} · {item.label||'Sem identificação'}</p>)}</div>}{error&&<FeedbackMessage>{error}</FeedbackMessage>}<DialogActions><button type="button" className="button ghost" disabled={busy} onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={busy||!tableId}>{busy?'Transferindo…':confirmOccupied?'Confirmar transferência':'Transferir'}</button></DialogActions></ModalCard></ModalOverlay>;
}
