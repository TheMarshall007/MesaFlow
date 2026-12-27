import {NotificationProvider} from './NotificationProvider.jsx';
import DialogActions from './DialogActions.jsx';
import DialogHeader from './DialogHeader.jsx';
import {createContext,useContext,useEffect,useRef,useState} from 'react';
import ModalOverlay,{ModalCard} from './ModalOverlay.jsx';

const ModalContext=createContext(null);

function PromptContent({request,finish}){
  const [value,setValue]=useState(request.defaultValue??'');
  return <ModalOverlay onDismiss={()=>finish(null)}>
    <ModalCard as="form" className="dialog-card" aria-labelledby="shared-prompt-title" onSubmit={event=>{event.preventDefault();finish(request.kind==='confirm'?true:value);}}>
      <DialogHeader id="shared-prompt-title" title={request.title||(request.kind==='confirm'?'Confirmar ação':'Informar valor')} onClose={()=>finish(null)}/>
      <p className="muted">{request.message}</p>
      {request.kind==='prompt'&&<label className="field">{request.label||'Valor'}<input required type={request.type||'text'} min={request.min} value={value} onChange={event=>setValue(event.target.value)}/></label>}
      <DialogActions><button type="button" className="button ghost" onClick={()=>finish(null)}>Cancelar</button><button type="submit" className="button primary">Confirmar</button></DialogActions>
    </ModalCard>
  </ModalOverlay>;
}

export function ModalProvider({children}){
  const [request,setRequest]=useState(null),pending=useRef(null);
  const finish=value=>{const resolve=pending.current;pending.current=null;setRequest(null);resolve?.(value);};
  const ask=(kind,message,options={})=>new Promise(resolve=>{
    if(pending.current){resolve(null);return;}
    pending.current=resolve;
    setRequest({kind,message,...options});
  });
  useEffect(()=>()=>{pending.current?.(null);pending.current=null;},[]);
  const actions={confirm:(message,options)=>ask('confirm',message,options),prompt:(message,options)=>ask('prompt',message,options)};
  return <NotificationProvider><ModalContext.Provider value={actions}>{children}{request&&<PromptContent request={request} finish={finish}/>}</ModalContext.Provider></NotificationProvider>;
}

export function useModalActions(){
  const context=useContext(ModalContext);
  if(!context)throw new Error('ModalProvider é necessário para usar modais de confirmação.');
  return context;
}
