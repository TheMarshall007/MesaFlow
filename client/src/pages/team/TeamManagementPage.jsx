import ManagementPanel from '../../components/ui/ManagementPanel.jsx';
import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import FilterToolbar from '../../components/ui/FilterToolbar.jsx';
import './team-management.css';
import ScrollList from '../../components/ui/ScrollList.jsx';
import Pagination from '../../components/ui/Pagination.jsx';
import FilterField from '../../components/ui/FilterField.jsx';
import TeamRecordCard from '../../components/team/TeamRecordCard.jsx';
import DialogHeader from '../../components/ui/DialogHeader.jsx';
import FormField from '../../components/ui/FormField.jsx';
import {useModalActions} from '../../components/ui/ModalProvider.jsx';
import ModalOverlay, {ModalCard} from '../../components/ui/ModalOverlay.jsx';
import {useEffect,useState} from 'react';
import EmptyState from '../../components/ui/EmptyState.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import StaffEditorDialog from '../../components/team/StaffEditorDialog.jsx';
import {requestJson} from '../../services/api.js';
import {staffApiPath} from '../../hooks/team/useStaffState.js';
import {normalizeTeamSearch} from '../../services/team/team-access.js';

function InviteDialog({invite,onClose}){
  return <ModalOverlay onDismiss={()=>{onClose();}}><ModalCard as="section" className="dialog-card" role="dialog" aria-modal="true" aria-labelledby="invite-result-title"><DialogHeader id="invite-result-title" title="Convite pronto" onClose={onClose} eyebrow="CONVITE DA EQUIPE"/><p className="subtle">Compartilhe este QR ou endereço com a pessoa. O convite expira em 24 horas e só pode ser usado uma vez.</p><img className="invite-qr" src={invite.qrDataUrl} alt="QR para ativar o acesso da equipe"/><FormField>Endereço de ativação<input readOnly value={invite.activationUrl} onFocus={event=>event.target.select()}/></FormField><button type="button" className="button primary" onClick={async()=>{try{await navigator.clipboard.writeText(invite.activationUrl);}catch{} }}>Copiar endereço</button></ModalCard></ModalOverlay>;
}

export default function TeamManagementPage({slug,data,onRefresh,onRoles=()=>{}}){
  const {notify}=useNotifications();
  const {confirm:confirmModal}=useModalActions();
  const [editing,setEditing]=useState(null),[invite,setInvite]=useState(null),[query,setQuery]=useState(''),[page,setPage]=useState(1),[pageSize,setPageSize]=useState(10);
  const [devicePageNumber,setDevicePage]=useState(1),[deviceSize,setDeviceSize]=useState(10);
  const devicePageCount=Math.max(1,Math.ceil(data.devices.length/deviceSize));
  const deviceCurrent=Math.min(devicePageNumber,devicePageCount);
  const devicePage=data.devices.slice((deviceCurrent-1)*deviceSize,deviceCurrent*deviceSize);
  useEffect(()=>{setDevicePage(previous=>Math.min(previous,devicePageCount));},[devicePageCount]);
  async function handleSaved(result){if(result?.activationUrl)setInvite(result);await onRefresh();}
  async function reissueInvite(person){if(!(await confirmModal(`Confirme presencialmente a identidade de ${person.display_name}. O acesso anterior será revogado imediatamente.`)))return;try{const result=await requestJson(staffApiPath(slug,`/users/${person.id}/invite`),{method:'POST'});setInvite(result);await onRefresh();}catch(error){notify(error.message,{type:'error'});}}
  async function revokeDevice(device){if(!(await confirmModal(`Revogar o acesso do dispositivo ${device.label}?`)))return;try{await requestJson(staffApiPath(slug,`/devices/${device.id}/revoke`),{method:'POST'});notify('Dispositivo revogado.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}}
  const memberName=new Map(data.staff.map(person=>[person.id,person.display_name]));
  const needle=normalizeTeamSearch(query),visibleStaff=data.staff.filter(person=>normalizeTeamSearch(`${person.display_name} ${person.full_name||''} ${person.username} ${person.roleName||person.role} ${!person.active?'Pausado':person.credentialReady?'Ativo':person.inviteRequired?'Convite pendente':'PIN temporário'}`).includes(needle));
  const pageCount=Math.max(1,Math.ceil(visibleStaff.length/pageSize));
  const currentPage=Math.min(page,pageCount);
  useEffect(()=>{setPage(previous=>Math.min(previous,pageCount));},[pageCount]);
  const pageStaff=visibleStaff.slice((currentPage-1)*pageSize,currentPage*pageSize);
  return <><ManagementPanel type="team" title="Equipe" description="Consulte pessoas, cargos atribuídos e acessos."  className="team-access-panel" actions={<><button type="button" className="button ghost" onClick={onRoles}>Cargos e permissões</button><button type="button" className="button primary" onClick={()=>setEditing({mode:'create-user'})}>Adicionar pessoa</button></>}><FilterToolbar label="Filtros da equipe"><FilterField label="Buscar pessoa"><input type="search" value={query} onChange={event=>{setQuery(event.target.value);setPage(1);}} placeholder="Nome, usuário, cargo ou estado" autoComplete="off"/></FilterField></FilterToolbar><ScrollList className="rows team-member-list" label="Lista de pessoas" resetKey={JSON.stringify([query,currentPage,pageSize])}>{visibleStaff.length? pageStaff.map(person=><TeamRecordCard key={person.id} title={person.display_name}
      status={<StatusBadge status={!person.active?'closed':person.credentialReady?'ready':'claimed'} label={!person.active?'Pausado':person.credentialReady?'Ativo':person.inviteRequired?'Convite pendente':'PIN temporário'}/>}
      subtitle={`${person.full_name||person.display_name} · @${person.username} · ${person.roleName||person.role}`}
      actions={<>{person.id!==data.currentUser.id&&<button type="button" className="button small ghost" onClick={()=>setEditing({mode:'member',person})}>Configurar</button>}<button type="button" className="button small ghost" onClick={()=>reissueInvite(person)}>{person.id===data.currentUser.id?'Trocar acesso deste dispositivo':'Novo convite'}</button></>}/>):<EmptyState>{data.staff.length?'Nenhuma pessoa encontrada.':'Nenhuma pessoa cadastrada.'}</EmptyState>}</ScrollList><Pagination page={currentPage} pageSize={pageSize} total={visibleStaff.length} onPageChange={setPage} onPageSizeChange={size=>{setPageSize(size);setPage(1);}}/></ManagementPanel>
    <ManagementPanel type="devices">
      <ScrollList className="rows team-member-list" label="Lista de acessos da equipe" resetKey={JSON.stringify([deviceCurrent,deviceSize])}>{data.devices.length?devicePage.map(device=>{
        const active=device.active===true||Number(device.active)===1;
        const person=data.staff.find(member=>member.id===device.user_id);
        return <TeamRecordCard key={device.id} title={`${memberName.get(device.user_id)||'Pessoa removida'} · ${device.label}`}
          status={<StatusBadge status={active?'ready':'closed'} label={active?'Ativo':'Revogado'}/>}
          subtitle={`Vinculado em ${device.created_at} · Último acesso ${device.last_seen_at||'ainda não registrado'}`}
          actions={active?<button type="button" className="button small danger" onClick={()=>revokeDevice(device)}>Revogar</button>:person?<button type="button" className="button small ghost" onClick={()=>reissueInvite(person)}>Liberar acesso</button>:null}/>;
      }):<EmptyState>Nenhum dispositivo vinculado.</EmptyState>}</ScrollList>
      {data.devices.length>0&&<Pagination page={deviceCurrent} pageSize={deviceSize} total={data.devices.length} onPageChange={setDevicePage} onPageSizeChange={size=>{setDeviceSize(size);setDevicePage(1);}}/>}
    </ManagementPanel>
    {editing&&<StaffEditorDialog slug={slug} mode={editing.mode} staff={editing.role||editing.person} roles={data.roles} permissionCatalog={data.permissionCatalog} onClose={()=>setEditing(null)} onSaved={handleSaved}/>}
    {invite&&<InviteDialog invite={invite} onClose={()=>setInvite(null)}/>}
  </>;
}
