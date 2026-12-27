import {useId} from 'react';
import PasswordField from './PasswordField.jsx';
import './password-confirmation.css';

export default function PasswordConfirmationFields({password,confirmation,onPasswordChange,onConfirmationChange}){
  const requirementId=useId();
  return <div className="password-confirmation-fields">
    <PasswordField label="Crie sua senha" visibilityLabel="senha de criação" required autoComplete="new-password" minLength={10} maxLength={200} value={password} onChange={onPasswordChange} descriptionId={requirementId}/>
    <small id={requirementId}>Use pelo menos 10 caracteres.</small>
    <PasswordField label="Confirme a senha" visibilityLabel="confirmação de senha" required autoComplete="new-password" minLength={10} maxLength={200} value={confirmation} onChange={onConfirmationChange}/>
  </div>;
}
