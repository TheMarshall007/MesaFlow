import {useState} from 'react';

export default function useOrderViewPreferences(slug,userId,area,defaultGrouping=false){
  const key='mesaflow:order-view:'+JSON.stringify([slug,userId,area]);
  const [preferences,setPreferences]=useState(()=>{
    const defaults={view:'list',grouped:defaultGrouping,prioritizeOldest:false};
    try{
      const saved=JSON.parse(localStorage.getItem(key)||'null');
      if(saved)return {...defaults,...saved,view:saved.view==='kanban'?'kanban':'list'};
      if(area==='kitchen'){
        const legacyView=localStorage.getItem('mesaflow:kitchen-view:'+slug);
        const legacyPriority=localStorage.getItem('mesaflow:kitchen-prioritize-oldest:'+slug);
        return {...defaults,view:legacyView==='kanban'?'kanban':'list',prioritizeOldest:legacyPriority==='true'};
      }
    }catch{}
    return defaults;
  });
  function update(patch){
    const next={...preferences,...patch};
    setPreferences(next);
    try{localStorage.setItem(key,JSON.stringify(next));}catch{}
  }
  return [preferences,update];
}
