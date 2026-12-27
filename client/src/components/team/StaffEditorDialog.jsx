import DialogActions from '../ui/DialogActions.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import FeedbackMessage from '../ui/FeedbackMessage.jsx';
import FormField from '../ui/FormField.jsx';
import CheckboxField from '../ui/CheckboxField.jsx';
import ModalOverlay, {ModalCard} from '../ui/ModalOverlay.jsx';
import {useRef,useState} from 'react';
import {requestJson} from '../../services/api.js';
import {staffApiPath} from '../../hooks/team/useStaffState.js';
import {extraPermissionsForRole} from '../../services/team/team-access.js';

export default function StaffEditorDialog({slug,mode,staff,roles,permissionCatalog,onClose,onSaved}){
  const [name,setName]=useState(mode==='role'?staff?.name||'':staff?.display_name||'');
  const [fullName,setFullName]=useState(staff?.full_name||'');
  const [username,setUsername]=useState(staff?.username||'');
  const [roleId,setRoleId]=useState(String(staff?.role_id||roles.find(role=>role.active)?.id||''));
  const [permissions,setPermissions]=useState(()=>new Set(mode==='role'?staff?.permissions||[]:staff?.additionalPermissions||[]));
  const [saving,setSaving]=useState(false),[error,setError]=useState('');
  const [nameError,setNameError]=useState(''),nameInput=useRef(null);
  const title=mode==='role'?(staff?'Editar cargo':'Criar cargo'):mode==='create-user'?'Adicionar pessoa':'Configurar acesso';
  function togglePermission(key){const next=new Set(permissions);next.has(key)?next.delete(key):next.add(key);setPermissions(next);}
  async function submit(event){event.preventDefault();if(mode==='role'&&name.trim().length<2){setNameError(name.trim()?'Informe pelo menos dois caracteres para o cargo.':'Você precisa preencher o nome do cargo.');nameInput.current?.focus();return;}setSaving(true);setError('');try{
    let result;
    if(mode==='role')result=await requestJson(staffApiPath(slug,staff?`/roles/${staff.id}`:'/roles'),{method:staff?'PATCH':'POST',body:JSON.stringify({name:name.trim(),permissions:[...permissions]})});
    else if(mode==='create-user')result=await requestJson(staffApiPath(slug,'/users'),{method:'POST',body:JSON.stringify({displayName:name.trim(),fullName:fullName.trim(),username:username.trim(),roleId:Number(roleId)})});
    else result=await requestJson(staffApiPath(slug,`/users/${staff.id}`),{method:'PATCH',body:JSON.stringify({roleId:Number(roleId),additionalPermissions:extraPermissionsForRole([...permissions],roles.find(role=>role.id===Number(roleId))?.permissions||[])})});
    await onSaved(result);onClose();
  }catch(saveError){setError(saveError.message);setSaving(false);}}
  const activeRoles=roles.filter(role=>role.active);
  return <ModalOverlay onDismiss={()=>{if(!saving)onClose();}}><ModalCard as="form" className="dialog-card team-editor-dialog" role="dialog" aria-modal="true" aria-labelledby="team-editor-title" noValidate={mode==='role'} onSubmit={submit}>
    <DialogHeader id="team-editor-title" title={title} onClose={onClose} eyebrow="ACESSO DA EQUIPE" disabled={saving}>{mode==='role'&&<FormField>Nome do cargo<input ref={nameInput} required minLength="2" maxLength="50" value={name} aria-invalid={Boolean(nameError)} aria-describedby={nameError?'role-name-error':undefined} onChange={event=>{setName(event.target.value);if(nameError)setNameError('');}}/>{nameError&&<small id="role-name-error" className="field-error" role="alert">{nameError}</small>}</FormField>}</DialogHeader>
    {mode==='role'?<><fieldset className="field permission-list"><legend>Permissões</legend>{Object.entries(permissionCatalog).map(([key,label])=><CheckboxField key={key} label={label} checked={permissions.has(key)} onChange={()=>togglePermission(key)}/>)}</fieldset></>:<><FormField>Nome na equipe<input required maxLength="80" value={name} onChange={event=>setName(event.target.value)}/></FormField>{mode==='create-user'&&<><FormField>Nome completo<input required maxLength="120" value={fullName} onChange={event=>setFullName(event.target.value)}/></FormField><FormField>Usuário de acesso<input required minLength="2" maxLength="32" pattern="[a-zA-Z0-9._-]+" autoComplete="off" value={username} onChange={event=>setUsername(event.target.value)}/></FormField></>}<FormField>Cargo<select required value={roleId} onChange={event=>setRoleId(event.target.value)}>{activeRoles.map(role=><option key={role.id} value={role.id}>{role.name}</option>)}</select></FormField>{mode==='member'&&<fieldset className="field permission-list"><legend>Acessos extras</legend>{Object.entries(permissionCatalog).map(([key,label])=>{const inherited=roles.find(role=>role.id===Number(roleId))?.permissions.includes(key);return <CheckboxField key={key} label={label} description={inherited?'Incluída no cargo':'Acesso adicional'} checked={inherited||permissions.has(key)} disabled={inherited} onChange={()=>togglePermission(key)}/>})}</fieldset>}</>}
    {error&&<FeedbackMessage>{error}</FeedbackMessage>}<DialogActions><button type="button" className="button ghost" disabled={saving} onClick={onClose}>Cancelar</button><button type="submit" className="button primary" disabled={saving||!roleId&&mode!=='role'}>{saving?'Salvando…':title}</button></DialogActions>
  </ModalCard></ModalOverlay>;
}
