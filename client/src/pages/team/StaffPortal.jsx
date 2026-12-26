import {useCallback,useEffect,useState} from 'react';
import {requestJson} from '../../services/api.js';
import KitchenQueuePage from '../kitchen/KitchenQueuePage.jsx';
import StaffDashboardPage from './StaffDashboardPage.jsx';
import StaffLoginPage from './StaffLoginPage.jsx';
import InviteActivationPage from './InviteActivationPage.jsx';

export default function StaffPortal({route}){
  const [screen,setScreen]=useState('loading'),[data,setData]=useState(null);
  const inviteToken=new URLSearchParams(window.location.search).get('invite');
  const inspect=useCallback(async()=>{
    try{
      const state=await requestJson(`/api/restaurants/${encodeURIComponent(route.slug)}/staff/state`);
      const permissions=state.currentUser.permissions||{};
      if(route.kind==='manager'&&!permissions.manageTeam){setData(state);setScreen('denied');}
      else if(permissions.kitchenQueue&&!permissions.viewOpenTabs){setData(state);setScreen('kitchen');}
      else if(permissions.viewOpenTabs||permissions.viewOrders||permissions.placeOrders||permissions.viewCalls||permissions.manageCalls||permissions.manageArrivals||permissions.manageProducts||permissions.managePromotions||permissions.manageTeam||permissions.manageSettings){setData(state);setScreen('staff');}
      else setScreen('legacy');
    }catch{
      setData(null);setScreen('login');
    }
  },[route.slug]);

  useEffect(()=>{if(!inviteToken)inspect();},[inspect,inviteToken]);

  if(inviteToken)return <InviteActivationPage slug={route.slug} token={inviteToken}/>;
  if(screen==='loading')return <main className="page narrow"><section className="panel loading-card">Abrindo a área da equipe…</section></main>;
  if(screen==='login')return <StaffLoginPage slug={route.slug} onSuccess={inspect}/>;
  if(screen==='kitchen'&&data)return <KitchenQueuePage slug={route.slug} initialState={data}/>;
  if(screen==='staff'&&data)return <StaffDashboardPage slug={route.slug} initialState={data}/>;
  if(screen==='denied')return <main className="page narrow"><section className="panel session-error" role="alert"><p className="eyebrow">ACESSO RESTRITO</p><h1>Esta área é exclusiva da gerência.</h1><p className="subtle">Seu perfil não tem acesso às configurações do restaurante.</p><a className="button primary" href={`/r/${encodeURIComponent(route.slug)}/equipe?ui=react`}>Ir para a equipe</a></section></main>;
  return <main className="page narrow"><section className="panel session-error" role="alert"><p className="eyebrow">ACESSO RESTRITO</p><h1>Seu perfil ainda não tem uma área habilitada.</h1><p className="subtle">Peça à gerência para revisar suas permissões.</p></section></main>;
}
