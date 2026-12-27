import {useCallback,useEffect,useState} from 'react';
import {requestJson} from '../../services/api.js';

export function staffApiPath(slug,suffix=''){
  return `/api/restaurants/${encodeURIComponent(slug)}/staff${suffix}`;
}

export default function useStaffState(slug,initialState){
  const [data,setData]=useState(initialState),[error,setError]=useState(null),[loading,setLoading]=useState(false);
  const refresh=useCallback(async()=>{
    setLoading(true);
    try{setData(await requestJson(staffApiPath(slug,'/state')));setError(null);}
    catch(loadError){setError(loadError);throw loadError;}
    finally{setLoading(false);}
  },[slug]);

  useEffect(()=>{
    const events=new EventSource(staffApiPath(slug,'/events'));
    let queued=false;
    const isEditing=()=>Boolean(document.querySelector('[role="dialog"]'))||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName);
    const reload=()=>{if(isEditing()){queued=true;return;}refresh().catch(()=>{});};
    const flush=()=>{if(queued&&!isEditing()){queued=false;refresh().catch(()=>{});}};
    const onFocusOut=()=>setTimeout(flush,0);
    const onVisibility=()=>{if(!document.hidden)flush();};
    const recoveryPoll=setInterval(reload,10000);
    for(const name of ['orders_changed','calls_changed','kitchen_grouping_changed','order_timing_changed'])events.addEventListener(name,reload);
    document.addEventListener('focusout',onFocusOut);document.addEventListener('visibilitychange',onVisibility);
    return ()=>{events.close();clearInterval(recoveryPoll);document.removeEventListener('focusout',onFocusOut);document.removeEventListener('visibilitychange',onVisibility);};
  },[refresh,slug]);

  return {data,error,loading,refresh};
}
