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

const sections=[['overview','Visão geral','viewOpenTabs'],['tables','Mesas e comandas','viewOpenTabs'],['orders','Pedidos','viewOrders'],['calls','Chamados','viewCalls'],['menu','Cardápio','manageProducts'],['promos','Promoções','managePromotions'],['team','Equipe','manageTeam'],['settings','Configurações','manageSettings']];

export default function StaffDashboardPage({slug,initialState,onLeaveReact}){
  const {data,error,refresh}=useStaffState(slug,initialState);
  const [activeView,setActiveView]=useState(()=>{const p=initialState.currentUser.permissions||{};return p.viewOpenTabs?'overview':p.openTabs||p.viewClosedTabs?'tables':p.viewCalls||p.manageCalls||p.manageArrivals?'calls':p.viewOrders||p.placeOrders?'orders':p.manageProducts?'menu':p.managePromotions?'promos':p.manageTeam?'team':'settings';}),[notice,setNotice]=useState('');
  const permissions=data.currentUser.permissions||{};
  useEffect(()=>{applyBrandTheme(data.restaurant.primary_color);},[data.restaurant.primary_color]);
  const views=useMemo(()=>sections.filter(([key,,permission])=>!permission||permissions[permission]||key==='tables'&&(permissions.openTabs||permissions.viewClosedTabs)||key==='calls'&&(permissions.manageCalls||permissions.manageArrivals)||key==='orders'&&(permissions.kitchenQueue||permissions.placeOrders)),[permissions]);
  const availableViews=views.filter(([key])=>['overview','calls','orders','tables','menu','promos','team','settings'].includes(key));
  const canAccessLegacy=views.some(([key])=>!['overview','calls','orders','tables','menu','promos','team','settings'].includes(key));

  async function callAction(item,action){
    const suffix=action==='arrival-done'?`/arrivals/${item.id}/done`:`/calls/${item.id}/${action}`;
    try{await requestJson(staffApiPath(slug,suffix),{method:'PATCH'});setNotice(action==='claim'?'Chamado assumido.':action==='arrival-done'?'Chegada registrada.':'Chamado concluído.');await refresh();}
    catch(actionError){setNotice(actionError.message);}
  }
  async function logout(){try{await requestJson(staffApiPath(slug,'/logout'),{method:'POST'});}finally{window.location.assign(`/r/${encodeURIComponent(slug)}/equipe`);}}

  const content=activeView==='calls'?<CallsPage data={data} onAction={callAction}/>:activeView==='orders'?<StaffOrdersPage slug={slug} data={data} onRefresh={refresh}/>:activeView==='tables'?<TableOperationsPage slug={slug} data={data} onRefresh={refresh}/>:activeView==='menu'?<ProductCatalogPage slug={slug} data={data} onRefresh={refresh}/>:activeView==='promos'?<PromotionManagementPage slug={slug} data={data} onRefresh={refresh}/>:activeView==='team'?<TeamManagementPage slug={slug} data={data} onRefresh={refresh}/>:activeView==='settings'?<RestaurantSettingsPage slug={slug} data={data} onRefresh={refresh}/>:<StaffOverviewPage data={data} onView={setActiveView} onAction={callAction}/>;
  return <StaffLayout data={data} slug={slug} views={availableViews} activeView={activeView} onView={setActiveView} onLogout={logout}>
    {notice&&<p role="status" className="kitchen-notice">{notice}</p>}{error&&<p role="alert" className="error-message">{error}</p>}{content}
    {canAccessLegacy&&<section className="panel react-legacy-bridge"><p className="eyebrow">MIGRAÇÃO EM ANDAMENTO</p><h2>Outras ferramentas da equipe</h2><p className="subtle">Mesas, pedidos, cardápio, promoções, equipe e configurações continuam disponíveis na tela atual enquanto cada fluxo é migrado.</p><button className="button ghost" type="button" onClick={onLeaveReact}>Abrir painel completo</button></section>}
  </StaffLayout>;
}
