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
  return <ModalOverlay onDismiss={()=>{if(!busy)onClose();}}><ModalCard as="form" className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="transfer-tab-title" onSubmit={transfer}><button className="dialog-close" type="button" aria-label="Fechar" disabled={busy} onClick={onClose}>×</button><p className="eyebrow">MESA {tab.table_number} · {tab.code}</p><h2 id="transfer-tab-title">Transferir comanda</h2><FormField>Mesa de destino<select required value={tableId} onChange={event=>{setTableId(event.target.value);setConfirmOccupied(false);setOccupied([]);setError('');}}><option value="">Selecione uma mesa</option>{destinations.map(table=><option key={table.id} value={table.id}>Mesa {table.number} · {table.area}</option>)}</select></FormField>{confirmOccupied&&<div className="panel"><p>As comandas abaixo permanecerão separadas:</p>{occupied.map(item=><p key={item.id}>{item.code} · {item.label||'Sem identificação'}</p>)}</div>}{error&&<FeedbackMessage>{error}</FeedbackMessage>}<div className="row-actions"><button type="button" className="button ghost" disabled={busy} onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={busy||!tableId}>{busy?'Transferindo…':confirmOccupied?'Confirmar transferência':'Transferir'}</button></div></ModalCard></ModalOverlay>;
}
