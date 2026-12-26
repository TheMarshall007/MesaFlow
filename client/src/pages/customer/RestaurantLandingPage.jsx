import {useEffect,useState} from 'react';
import {requestJson} from '../../services/api.js';
import {applyBrandTheme} from '../../services/brand/applyBrandTheme.js';
import QrScannerDialog from '../../components/customer/QrScannerDialog.jsx';
import LandingStory from '../../components/customer/LandingStory.jsx';

export default function RestaurantLandingPage({route}){
  const [data,setData]=useState(null),[error,setError]=useState(''),[scannerOpen,setScannerOpen]=useState(false);
  async function load(){setError('');try{const result=await requestJson(`/api/public/${encodeURIComponent(route.slug)}/landing`);setData(result);applyBrandTheme(result.restaurant.accentColor||result.restaurant.primaryColor);document.title=`${result.restaurant.name} · Cardápio e atendimento`;}catch(loadError){setError(loadError.message||'Tente novamente em instantes.');}}
  useEffect(()=>{load();},[route.slug]);
  if(error)return <main className="page narrow"><section className="panel landing-error"><p className="eyebrow">CARDÁPIO DA CASA</p><h1>Não foi possível carregar a apresentação.</h1><p className="subtle" role="alert">{error}</p><button className="button primary" onClick={load}>Tentar novamente</button></section></main>;
  if(!data)return <main className="page narrow"><section className="panel loading-card" aria-live="polite">Carregando a apresentação da casa…</section></main>;
  return <><header className="topbar"><a className="wordmark" href={`/r/${encodeURIComponent(route.slug)}`} aria-label={`${data.restaurant.name} início`}><span className="mark">M</span><span>mesa<span className="gold">flow</span></span></a><div className="top-meta"><span className="live-dot"/><span>Mesa digital</span><a className="text-button" href={`/r/${encodeURIComponent(route.slug)}/equipe?ui=react`}>Equipe</a></div></header><LandingStory data={data} onQr={()=>setScannerOpen(true)}/><QrScannerDialog open={scannerOpen} slug={route.slug} onClose={()=>setScannerOpen(false)}/></>;
}
