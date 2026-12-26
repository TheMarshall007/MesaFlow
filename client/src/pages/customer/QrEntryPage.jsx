import {useEffect,useState} from 'react';
import {requestJson} from '../../services/api.js';
import CustomerOrderingPage from './CustomerOrderingPage.jsx';

const customerPath=(slug,token)=>`/r/${encodeURIComponent(slug)}/mesa/${encodeURIComponent(token)}`;

export default function QrEntryPage({route}){
  const [customerRoute,setCustomerRoute]=useState(null),[state,setState]=useState('loading'),[error,setError]=useState('');

  useEffect(()=>{
    let active=true;
    async function resolveEntry(){
      const kind=route.kind==='tableCustomer'?'table':'card';
      try{
        const entry=await requestJson(`/api/public/${encodeURIComponent(route.slug)}/${kind}/${encodeURIComponent(route.token)}`);
        if(!active)return;
        if(entry.state==='unassigned'){
          setState('unassigned');
          return;
        }
        if(entry.state!=='ready'||!entry.customerToken)throw new Error(kind==='table'?'QR da mesa não encontrado':'Cartão não encontrado');
        const path=customerPath(route.slug,entry.customerToken);
        window.history.replaceState(null,'',path);
        setCustomerRoute({kind:'customer',slug:route.slug,token:entry.customerToken});
      }catch(resolveError){
        if(active){setError(resolveError.status===404?(kind==='table'?'QR da mesa não encontrado':'Cartão não encontrado'):(kind==='table'?'Não foi possível abrir esta mesa agora.':'Não foi possível abrir este cartão agora.'));setState('error');}
      }
    }
    resolveEntry();
    return ()=>{active=false;};
  },[route.kind,route.slug,route.token]);

  if(customerRoute)return <CustomerOrderingPage route={customerRoute}/>;
  const isTable=route.kind==='tableCustomer';
  return <><header className="topbar"><a className="wordmark" href={`/r/${encodeURIComponent(route.slug)}`} aria-label="MesaFlow início"><span className="mark">M</span><span>mesa<span className="gold">flow</span></span></a><div className="top-meta"><span className="live-dot"/><span>Mesa digital</span><a className="text-button" href={`/r/${encodeURIComponent(route.slug)}/equipe?ui=react`}>Equipe</a></div></header><main className="page narrow"><section className="panel qr-entry-state" aria-live="polite">
    {state==='loading'?<><p className="eyebrow">ACESSO PELO QR</p><h1>Abrindo sua comanda…</h1><p className="subtle">Estamos verificando o acesso desta mesa.</p></>:null}
    {state==='unassigned'?<><p className="eyebrow">CARTÃO FÍSICO</p><h1>Este cartão ainda não foi atribuído.</h1><p className="subtle">Peça à equipe para atribuir este cartão à sua mesa.</p></>:null}
    {state==='error'?<><h1>{isTable?'Não foi possível abrir esta mesa.':'Não foi possível abrir este cartão.'}</h1><p className="subtle" role="alert">{error}</p><a className="button primary" href={`/r/${encodeURIComponent(route.slug)}`}>Voltar ao início</a></>:null}
  </section></main></>;
}
