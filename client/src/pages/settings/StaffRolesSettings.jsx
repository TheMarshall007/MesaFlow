import {useState} from 'react';
import ManagementPanel from '../../components/ui/ManagementPanel.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import TeamRecordCard from '../../components/team/TeamRecordCard.jsx';
import RolePermissionsSummary from '../../components/team/RolePermissionsSummary.jsx';
import StaffEditorDialog from '../../components/team/StaffEditorDialog.jsx';
import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import {useModalActions} from '../../components/ui/ModalProvider.jsx';
import {requestJson} from '../../services/api.js';
import {staffApiPath} from '../../hooks/team/useStaffState.js';

export default function StaffRolesSettings({slug,data,onRefresh}){
  const {notify}=useNotifications();
  const {confirm:confirmModal}=useModalActions();
  const [editing,setEditing]=useState(null);
  async function archiveRole(role){if(!(await confirmModal(`Arquivar o cargo ${role.name}?`)))return;try{await requestJson(staffApiPath(slug,`/roles/${role.id}`),{method:'DELETE'});notify('Cargo arquivado.');await onRefresh();}catch(error){notify(error.message,{type:'error'});}}

  return <><div id="settings-staff-roles" tabIndex={-1}>
<ManagementPanel type="roles" actions={<><button type="button" className="button primary" onClick={()=>setEditing({mode:'role'})}>Criar cargo</button></>}><div className="rows settings-record-list">{data.roles.filter(role=>role.active).map(role=><TeamRecordCard key={role.id} title={role.name} status={Boolean(role.protected)&&<StatusBadge status="ready" label="Protegido"/>} subtitle={<RolePermissionsSummary permissions={role.permissions} catalog={data.permissionCatalog}/> } actions={!role.protected&&<><button className="button small ghost" onClick={()=>setEditing({mode:'role',role})}>Editar</button><button className="button small danger" onClick={()=>archiveRole(role)}>Arquivar</button></>}/>)}</div></ManagementPanel>
  </div>{editing&&<StaffEditorDialog slug={slug} mode="role" staff={editing.role} roles={data.roles} permissionCatalog={data.permissionCatalog} onClose={()=>setEditing(null)} onSaved={onRefresh}/>}</>;
}
