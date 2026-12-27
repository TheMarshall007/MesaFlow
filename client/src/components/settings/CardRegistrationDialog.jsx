import ModalOverlay,{ModalCard} from '../ui/ModalOverlay.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import DialogActions from '../ui/DialogActions.jsx';
import FormField from '../ui/FormField.jsx';

export default function CardRegistrationDialog({count,prefix,onCountChange,onPrefixChange,onSubmit,onClose,saving}){
  return <ModalOverlay onDismiss={()=>{if(!saving)onClose();}}>
    <ModalCard as="form" className="dialog-card" aria-labelledby="card-registration-title" onSubmit={onSubmit}>
      <DialogHeader id="card-registration-title" eyebrow="QR INDIVIDUAL" title="Cadastrar cartões" onClose={onClose} disabled={saving}/>
      <FormField>Quantidade (até 500)<input required type="number" min="1" max="500" value={count} onChange={event=>onCountChange(event.target.value)}/></FormField>
      <FormField>Identificação<input maxLength="40" value={prefix} onChange={event=>onPrefixChange(event.target.value)}/></FormField>
      <p className="subtle">Cada cartão recebe um QR individual.</p>
      <DialogActions><button type="button" className="button ghost" disabled={saving} onClick={onClose}>Cancelar</button>
        <button type="submit" className="button primary" disabled={saving}>{saving?'Cadastrando…':'Cadastrar cartões e QRs'}</button></DialogActions>
    </ModalCard>
  </ModalOverlay>;
}
