import {useCallback,useEffect,useState} from 'react';
import {requestJson} from '../../shared/api.js';
import LegacyPortal from '../legacy/LegacyPortal.jsx';
import KitchenQueuePage from '../kitchen/KitchenQueuePage.jsx';

export default function ReactStaffPortal({route}){
  const [screen,setScreen]=useState('loading'),[data,setData]=useState(null);
  const [authenticated,setAuthenticated]=useState(false);
  const inspect=useCallback(async()=>{
    try{
      const state=await requestJson(`/api/restaurants/${encodeURIComponent(route.slug)}/staff/state`);
      setAuthenticated(true);
      const permissions=state.currentUser.permissions||{};
      if(permissions.kitchenQueue&&!permissions.viewOpenTabs){setData(state);setScreen('kitchen');}
      else setScreen('legacy');
    }catch{
      setAuthenticated(false);setScreen('legacy');
    }
  },[route.slug]);

  useEffect(()=>{
    inspect();
    const interval=setInterval(()=>{if(!authenticated)inspect();},2000);
    return ()=>clearInterval(interval);
  },[authenticated,inspect]);

  if(screen==='loading')return <main className="page narrow"><section className="panel loading-card">Abrindo a área da equipe…</section></main>;
  if(screen==='kitchen'&&data)return <KitchenQueuePage slug={route.slug} initialState={data}/>;
  return <LegacyPortal route={route}/>;
}
