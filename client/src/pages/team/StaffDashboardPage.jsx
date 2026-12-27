import {useModalActions} from '../../components/ui/ModalProvider.jsx';
import {useNotifications} from '../../components/ui/NotificationProvider.jsx';
import FeedbackMessage from '../../components/ui/FeedbackMessage.jsx';
import {useEffect,useMemo,useState} from 'react';
import StaffLayout from '../../components/team/StaffLayout.jsx';
import useStaffState,{staffApiPath} from '../../hooks/team/useStaffState.js';
import {requestJson} from '../../services/api.js';
import TableOperationsPage from '../tabs/TableOperationsPage.jsx';
import ProductCatalogPage from '../menu/ProductCatalogPage.jsx';
import PromotionManagementPage from '../menu/PromotionManagementPage.jsx';
import TeamManagementPage from './TeamManagementPage.jsx';
import RestaurantSettingsPage from '../settings/RestaurantSettingsPage.jsx';
import StaffOrdersPage from '../kitchen/StaffOrdersPage.jsx';
import StaffOverviewPage from '../service/StaffOverviewPage.jsx';
import CallsPage from '../service/CallsPage.jsx';
import {applyBrandTheme} from '../../services/brand/applyBrandTheme.js';
import StaffLoginPage from './StaffLoginPage.jsx';
import {initialStaffView,staffViewsFor,staffSessionExpired} from '../../services/navigation/staff-access.js';

export default function StaffDashboardPage({slug,initialState}){
  const {notify}=useNotifications();
  const {confirm:confirmModal}=useModalActions();
  const {data,error,refresh}=useStaffState(slug,initialState);
  const [activeView,setActiveView]=useState(()=>initialStaffView(initialState.currentUser.permissions||{}));
  const [settingsSection,setSettingsSection]=useState(null),[settingsDirty,setSettingsDirty]=useState(false);
  const permissions=data.currentUser.permissions||{};
  useEffect(()=>{applyBrandTheme(data.restaurant.primary_color);},[data.restaurant.primary_color]);
  const availableViews=useMemo(()=>staffViewsFor(permissions),[permissions]);
  useEffect(()=>{if(!availableViews.some(([key])=>key===activeView)&&!(activeView==='settings'&&settingsSection==='roles'&&permissions.manageTeam))setActiveView(initialStaffView(permissions));},[activeView,availableViews,permissions,settingsSection]);
  useEffect(()=>{if(activeView==='settings'&&settingsSection==='roles'){const section=document.getElementById('settings-staff-roles');section?.focus();section?.scrollIntoView?.({block:'start'});}},[activeView,settingsSection]);
  useEffect(()=>{if(!settingsDirty)return;const warn=event=>{event.preventDefault();event.returnValue='';};window.addEventListener('beforeunload',warn);return ()=>window.removeEventListener('beforeunload',warn);},[settingsDirty]);
  async function canLeaveSettings(){return !settingsDirty||await confirmModal('Há alterações não salvas em Configurações. Deseja sair e descartá-las?');}
  async function changeView(view){if(view===activeView)return;if(activeView==='settings'&&!(await canLeaveSettings()))return;setSettingsDirty(false);setSettingsSection(null);setActiveView(view);}
  if(staffSessionExpired(error))return <StaffLoginPage slug={slug} onSuccess={refresh}/>;

  async function callAction(item,action){
    const suffix=action==='arrival-done'?`/arrivals/${item.id}/done`:`/calls/${item.id}/${action}`;
    try{await requestJson(staffApiPath(slug,suffix),{method:'PATCH'});notify(action==='claim'?'Chamado assumido.':action==='arrival-done'?'Chegada registrada.':'Chamado concluído.');await refresh();}
    catch(actionError){notify(actionError.message,{type:'error'});}
  }
  async function logout(){if(!(await canLeaveSettings()))return;try{await requestJson(staffApiPath(slug,'/logout'),{method:'POST'});}finally{window.location.assign(`/r/${encodeURIComponent(slug)}/equipe`);}}

  const content=activeView==='calls'?<CallsPage slug={slug} data={data} onAction={callAction} onRefresh={refresh}/>:activeView==='orders'?<StaffOrdersPage slug={slug} data={data} onRefresh={refresh}/>:activeView==='tables'?<TableOperationsPage slug={slug} data={data} onRefresh={refresh} onSettings={()=>{setSettingsSection('qr');setActiveView('settings');}}/>:activeView==='menu'?<ProductCatalogPage slug={slug} data={data} onRefresh={refresh}/>:activeView==='promos'?<PromotionManagementPage slug={slug} data={data} onRefresh={refresh}/>:activeView==='team'?<TeamManagementPage slug={slug} data={data} onRefresh={refresh} onRoles={()=>{setSettingsSection('roles');setActiveView('settings');}}/>:activeView==='settings'?<RestaurantSettingsPage slug={slug} data={data} onRefresh={refresh} rolesOnly={!permissions.manageSettings} initialSection={settingsSection} onDirtyChange={setSettingsDirty}/>:<StaffOverviewPage data={data} onView={setActiveView} onAction={callAction}/>;
  return <StaffLayout data={data} slug={slug} views={availableViews} activeView={activeView} onView={changeView} onLogout={logout}>
    {error&&<FeedbackMessage>{error.message}</FeedbackMessage>}{content}
  </StaffLayout>;
}
