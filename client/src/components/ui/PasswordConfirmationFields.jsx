import {useId,useState} from 'react';
import FormField from './FormField.jsx';
import './password-confirmation.css';

export default function PasswordConfirmationFields({password,confirmation,onPasswordChange,onConfirmationChange}){
  const [visible,setVisible]=useState(false),requirementId=useId();
  const type=visible?'text':'password';
  return <div className="password-confirmation-fields">
    <FormField>Crie sua senha
      <input required type={type} autoComplete="new-password" minLength={10} maxLength={200} value={password} onChange={e=>onPasswordChange(e.target.value)} aria-describedby={requirementId}/>
    </FormField>
    <small id={requirementId}>Use pelo menos 10 caracteres.</small>
    <FormField>Confirme a senha
      <input required type={type} autoComplete="new-password" minLength={10} maxLength={200} value={confirmation} onChange={e=>onConfirmationChange(e.target.value)}/>
    </FormField>
    <label className="password-visibility"><input type="checkbox" checked={visible} onChange={e=>setVisible(e.target.checked)}/> Mostrar senhas</label>
  </div>;
}
