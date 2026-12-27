import {useEffect,useState} from 'react';
import ModalOverlay,{ModalCard} from '../ui/ModalOverlay.jsx';
import DialogHeader from '../ui/DialogHeader.jsx';
import {callLabels,completedCallDelay} from '../../services/customer/customer-ui.js';

export default function CustomerServiceWidget({call,onCall,busy,cartVisible}){
  const [dialog,setDialog]=useState(false),[expanded,setExpanded]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(''),[expired,setExpired]=useState(null);
  const current=call?.status==='done'&&expired===call.id?null:call;
  useEffect(()=>{
    if(!call){setExpanded(false);return;}
    setExpanded(true);
    const delay=completedCallDelay(call);
    if(delay===null)return;
    const timer=setTimeout(()=>{setExpired(call.id);setExpanded(false);},delay);
    return ()=>clearTimeout(timer);
  },[call?.id,call?.status,call?.updated_at,call?.updatedAt]);
  async function submit(event){
    event.preventDefault();setError('');
    try{await onCall(message.trim());setMessage('');setDialog(false);setExpanded(true);}
    catch(e){setError(e.message||'Não foi possível enviar o chamado.');}
  }
  const stage=['open','claimed','done'].indexOf(current?.status);
  return <div className={'customer-service-widget'+(cartVisible?' with-cart':'')}>
    {current&&expanded&&<section className="customer-service-panel" aria-label="Acompanhamento do atendimento">
      <div className="service-panel-heading"><div><p className="eyebrow">Atendimento</p><h3>Seu chamado</h3></div><button type="button" className="dialog-close" aria-label="Recolher atendimento" onClick={()=>setExpanded(false)}>×</button></div>
      {current.message&&<p className="subtle">{current.message}</p>}
      <ol className="service-timeline">{['open','claimed','done'].map((status,i)=><li key={status} className={i<=stage?'reached':''} aria-current={i===stage?'step':undefined}>{callLabels[status]}</li>)}</ol>
      <p role="status" className="subtle">{stage===2?'Atendimento finalizado.':stage===1?'Um garçom está indo até sua mesa.':'A equipe recebeu seu chamado.'}</p>
    </section>}
    <button type="button" className="customer-service-fab" data-status={current?.status||'idle'} aria-expanded={Boolean(current&&expanded)}
      onClick={()=>current?setExpanded(v=>!v):(setError(''),setDialog(true))}>
      <span aria-hidden="true">✦</span>{callLabels[current?.status]||'Atendimento'}<svg className="service-chevron" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d={current&&expanded?"m6 15 6-6 6 6":"m6 9 6 6 6-6"}/></svg>
    </button>
    {dialog&&<ModalOverlay onDismiss={()=>{if(!busy)setDialog(false);}}><ModalCard as="form" className="dialog-card customer-dialog" aria-labelledby="call-title" onSubmit={submit}>
      <DialogHeader id="call-title" eyebrow="Atendimento" title="Chamar garçom" onClose={()=>setDialog(false)} disabled={busy}/>
      <p className="subtle">Peça a visita de um atendente à sua mesa.</p>
      <label className="field">Mensagem opcional<textarea value={message} maxLength={180} onChange={e=>setMessage(e.target.value)} placeholder="Se quiser, conte o que precisa."/></label>
      {error&&<p role="alert" className="error-message">{error}</p>}
      <button type="submit" className="button primary full" disabled={busy}>{busy?'Enviando…':'Chamar garçom'}</button>
    </ModalCard></ModalOverlay>}
  </div>;
}
