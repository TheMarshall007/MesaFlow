import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import SearchField from '../../components/ui/SearchField.jsx';
import DialogHeader from '../../components/ui/DialogHeader.jsx';
import PanelHeader from '../../components/ui/PanelHeader.jsx';
import FormField from '../../components/ui/FormField.jsx';
import {useModalActions} from '../../components/ui/ModalProvider.jsx';
import ModalOverlay, {ModalCard} from '../../components/ui/ModalOverlay.jsx';
﻿import {useState} from 'react';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import StaffEditorDialog from '../../components/team/StaffEditorDialog.jsx';
import {requestJson} from '../../services/api.js';
import {staffApiPath} from '../../hooks/team/useStaffState.js';
import {normalizeTeamSearch} from '../../services/team/team-access.js';

function InviteDialog({invite,onClose}){
  return <ModalOverlay onDismiss={()=>{onClose();}}><ModalCard as="section" className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="invite-result-title"><DialogHeader id="invite-result-title" title="Convite pronto" onClose={onClose} eyebrow="CONVITE DA EQUIPE"/><p className="subtle">Compartilhe este QR ou endereço com a pessoa. O convite expira em 24 horas e só pode ser usado uma vez.</p><img className="invite-qr" src={invite.qrDataUrl} alt="QR para ativar o acesso da equipe"/><FormField>Endereço de ativação<input readOnly value={invite.activationUrl} onFocus={event=>event.target.select()}/></FormField><button type="button" className="button primary" onClick={async()=>{try{await navigator.clipboard.writeText(invite.activationUrl);}catch{} }}>Copiar endereço</button></ModalCard></ModalOverlay>;
}

export default function TeamManagementPage({slug,data,onRefresh}){
  const {notify}=useNotifications();
  const {confirm:confirmModal}=useModalActions();
  const [editing,setEditing]=useState(null),[invite,setInvite]=useState(null),[query,setQuery]=useState('');
  async function handleSaved(result){if(result?.activationUrl)setInvite(result);await onRefresh();}
  async function reissueInvite(person){if(!(await confirmModal(`Confirme presencialmente a identidade de ${person.display_name}. O acesso anterior será revogado imediatamente.`)))return;try{const result=await requestJson(staffApiPath(slug,`/users/${person.id}/invite`),{method:'POST'});setInvite(result);await onRefresh();}catch(error){notify(error.message,{type:'error'});}}
  async function revokeDevice(device){if(!(await confirmModal(`Revogar o acesso do dispositivo ${device.label}?`)))return;try{await requestJson(staffApiPath(slug,`/devices/${device.id}/revoke`),{method:'POST'});notify('Dispositivo revogado.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}}
  async function archiveRole(role){if(!(await confirmModal(`Arquivar o cargo ${role.name}?`)))return;try{await requestJson(staffApiPath(slug,`/roles/${role.id}`),{method:'DELETE'});notify('Cargo arquivado.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}}
  const memberName=new Map(data.staff.map(person=>[person.id,person.display_name]));
  const needle=normalizeTeamSearch(query),visibleStaff=data.staff.filter(person=>normalizeTeamSearch(`${person.display_name} ${person.full_name||''} ${person.username} ${person.roleName||person.role} ${!person.active?'Pausado':person.credentialReady?'Ativo':person.inviteRequired?'Convite pendente':'PIN temporário'}`).includes(needle));
  return <><section className="panel team-access-panel"><PanelHeader><div><p className="eyebrow">ACESSO DO RESTAURANTE</p><h2>Equipe, cargos e permissões</h2><p className="subtle">Cada pessoa recebe as permissões do cargo e pode receber acessos extras.</p></div><button type="button" className="button small primary" onClick={()=>setEditing({mode:'create-user'})}>Adicionar pessoa</button></PanelHeader><SearchField fieldClassName="staff-search-field" label="Buscar pessoa" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Nome, usuário, cargo ou estado" autoComplete="off"/><div className="rows">{visibleStaff.length?visibleStaff.map(person=><article className="row staff-member" key={person.id}><div className="row-main"><div className="row-title">{person.display_name} <StatusBadge status={!person.active?'closed':person.credentialReady?'ready':'claimed'} label={!person.active?'Pausado':person.credentialReady?'Ativo':person.inviteRequired?'Convite pendente':'PIN temporário'}/></div><div className="row-sub">{person.full_name||person.display_name} · @{person.username} · {person.roleName||person.role}</div></div><div className="row-actions">{person.id!==data.currentUser.id&&<button className="button small ghost" onClick={()=>setEditing({mode:'member',person})}>Configurar</button>}<button className="button small ghost" onClick={()=>reissueInvite(person)}>{person.id===data.currentUser.id?'Trocar acesso deste dispositivo':'Novo convite'}</button></div></article>):<EmptyState>{data.staff.length?'Nenhuma pessoa encontrada.':'Nenhuma pessoa cadastrada.'}</EmptyState>}</div></section>
    <section className="panel"><PanelHeader><div><p className="eyebrow">CONFIGURAÇÃO DO RESTAURANTE</p><h2>Cargos</h2></div><button type="button" className="button small primary" onClick={()=>setEditing({mode:'role'})}>Criar cargo</button></PanelHeader><div className="rows">{data.roles.filter(role=>role.active).map(role=><article className="row" key={role.id}><div className="row-main"><div className="row-title">{role.name} {role.protected&&<StatusBadge status="ready" label="Protegido"/>}</div><div className="row-sub">{role.permissions.map(key=>data.permissionCatalog[key]||key).join(' · ')||'Sem permissões atribuídas'}</div></div>{!role.protected&&<div className="row-actions"><button className="button small ghost" onClick={()=>setEditing({mode:'role',role})}>Editar</button><button className="button small danger" onClick={()=>archiveRole(role)}>Arquivar</button></div>}</article>)}</div></section>
    <section className="panel"><PanelHeader><div><p className="eyebrow">DISPOSITIVOS VINCULADOS</p><h2>Acessos da equipe</h2></div></PanelHeader><div className="rows">{data.devices.length?data.devices.map(device=><article className="row" key={device.id}><div className="row-main"><div className="row-title">{memberName.get(device.user_id)||'Pessoa removida'} · {device.label} <StatusBadge status={device.active?'ready':'closed'} label={device.active?'Ativo':'Revogado'}/></div><div className="row-sub">Vinculado em {device.created_at} · ?ltimo acesso {device.last_seen_at||'ainda não registrado'}</div></div>{device.active&&<button className="button small danger" onClick={()=>revokeDevice(device)}>Revogar</button>}</article>):<EmptyState>Nenhum dispositivo vinculado.</EmptyState>}</div></section>
    {editing&&<StaffEditorDialog slug={slug} mode={editing.mode} staff={editing.role||editing.person} roles={data.roles} permissionCatalog={data.permissionCatalog} onClose={()=>setEditing(null)} onSaved={handleSaved}/>}
    {invite&&<InviteDialog invite={invite} onClose={()=>setInvite(null)}/>}
  </>;
}
