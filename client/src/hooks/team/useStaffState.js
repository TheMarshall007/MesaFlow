import {useCallback,useEffect,useState} from 'react';
import {requestJson} from '../../services/api.js';

export function staffApiPath(slug,suffix=''){
  return `/api/restaurants/${encodeURIComponent(slug)}/staff${suffix}`;
}

export default function useStaffState(slug,initialState){
  const [data,setData]=useState(initialState),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  const refresh=useCallback(async()=>{
    setLoading(true);
    try{setData(await requestJson(staffApiPath(slug,'/state')));setError('');}
    catch(loadError){setError(loadError.message);throw loadError;}
    finally{setLoading(false);}
  },[slug]);

  useEffect(()=>{
    const events=new EventSource(staffApiPath(slug,'/events'));
    const reload=()=>refresh().catch(()=>{});
    const recoveryPoll=setInterval(reload,10000);
    for(const name of ['orders_changed','calls_changed','kitchen_grouping_changed'])events.addEventListener(name,reload);
    return ()=>{events.close();clearInterval(recoveryPoll);};
  },[refresh,slug]);

  return {data,error,loading,refresh};
}
