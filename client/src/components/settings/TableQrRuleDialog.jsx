import {useRef,useState} from 'react';
import ModalOverlay,{ModalCard} from '../ui/ModalOverlay.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import DialogActions from '../ui/DialogActions.jsx';
import FormField from '../ui/FormField.jsx';
import CheckboxField from '../ui/CheckboxField.jsx';

export default function TableQrRuleDialog({tables,defaults,fields,saving,onClose,onSave}){
  const [tableId,setTableId]=useState(''),[values,setValues]=useState(defaults);
  const [tableError,setTableError]=useState(''),tableSelect=useRef(null);
  function submit(event){event.preventDefault();if(!tableId){setTableError('Selecione uma mesa para adicionar a regra.');tableSelect.current?.focus();return;}onSave(Number(tableId),values);}
  return <ModalOverlay onDismiss={()=>{if(!saving)onClose();}}>
    <ModalCard as="form" className="dialog-card table-qr-rule-dialog" aria-labelledby="table-rule-title" noValidate onSubmit={submit}>
      <DialogHeader id="table-rule-title" eyebrow="QR POR MESA" title="Adicionar regra" onClose={onClose} disabled={saving}/>
      <FormField>Mesa<select ref={tableSelect} aria-label="Mesa" required value={tableId} aria-invalid={Boolean(tableError)} aria-describedby={tableError?'table-rule-error':undefined} onChange={event=>{setTableId(event.target.value);if(tableError)setTableError('');}}>
        <option value="">Selecione uma mesa</option>
        {tables.map(table=><option key={table.id} value={table.id}>Mesa {table.number} · {table.area}</option>)}
      </select>{tableError&&<small id="table-rule-error" className="field-error" role="alert">{tableError}</small>}</FormField>
      <p className="subtle">As opções começam com o padrão da casa e valem até encerrar a ocupação.</p>
      <fieldset className="table-qr-rule-options"><legend>Regras da mesa</legend>
        {fields.map(([key,label])=><CheckboxField key={key} label={label} checked={Boolean(values[key])} onChange={event=>{const checked=event.target.checked;setValues(current=>({...current,[key]:checked}));}}/>)}
      </fieldset>
      <DialogActions><button type="button" className="button ghost" disabled={saving} onClick={onClose}>Cancelar</button>
        <button type="submit" className="button primary" disabled={saving}>{saving?'Salvando…':'Adicionar regra'}</button></DialogActions>
    </ModalCard>
  </ModalOverlay>;
}
