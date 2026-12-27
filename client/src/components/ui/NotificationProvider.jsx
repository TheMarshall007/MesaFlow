import {createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import './notification.css';

const NotificationContext=createContext(null);

export function NotificationProvider({children}){
  const [messages,setMessages]=useState([]);
  const timers=useRef(new Map()),sequence=useRef(0);
  const dismiss=useCallback(id=>{
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setMessages(items=>items.filter(item=>item.id!==id));
  },[]);
  const notify=useCallback((message,{type='success',duration=5000}={})=>{
    if(!message)return;
    for(const timer of timers.current.values())clearTimeout(timer);
    timers.current.clear();
    const id=++sequence.current;
    setMessages([{id,message,type}]);
    timers.current.set(id,setTimeout(()=>dismiss(id),duration));
    return id;
  },[dismiss]);
  useEffect(()=>()=>{for(const timer of timers.current.values())clearTimeout(timer);timers.current.clear();},[]);
  return <NotificationContext.Provider value={notify}>{children}{typeof document!=='undefined'&&createPortal(
    <div className="notification-stack">{messages.map(({id,message,type})=><div key={id} className={'notification-toast notification-'+type} role={type==='error'?'alert':'status'}>
      <span className="notification-icon" aria-hidden="true">{type==='error'?'!':'✓'}</span><span>{message}</span>
      <button type="button" aria-label="Dispensar notificação" onClick={()=>dismiss(id)}>×</button>
    </div>)}</div>,document.body
  )}</NotificationContext.Provider>;
}

export function useNotifications(){
  const notify=useContext(NotificationContext);
  if(!notify)throw new Error('NotificationProvider é necessário para notificações.');
  return {notify};
}
