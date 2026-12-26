import {resolvePortal} from './shared/resolve-portal.js';
import LegacyPortal from './features/legacy/LegacyPortal.jsx';
import CustomerOrderingPage from './features/customer/CustomerOrderingPage.jsx';
import ReactStaffPortal from './features/team/ReactStaffPortal.jsx';
import QrEntryPage from './features/customer/QrEntryPage.jsx';

const portalNames={
  home:'Apresentação do restaurante',
  customer:'Cardápio e comanda do cliente',
  tableCustomer:'Entrada por QR da mesa',
  cardCustomer:'Entrada por cartão QR',
  staff:'Área da equipe',
  manager:'Gestão do restaurante'
};

export default function App(){
  const route=resolvePortal(window.location);
  if(route.kind==='customer')return <CustomerOrderingPage route={route}/>;
  if(route.kind==='tableCustomer'||route.kind==='cardCustomer')return <QrEntryPage route={route}/>;
  if(route.kind==='staff')return <ReactStaffPortal route={route}/>;
  return <>
    <header className="topbar react-preview-bar">
      <a className="wordmark" href={`${window.location.pathname}?ui=react`} aria-label="MesaFlow React">
        <span className="mark">M</span><span>mesa<span className="gold">flow</span></span>
      </a>
      <div className="top-meta"><span className="live-dot"/><span>Prévia React</span></div>
    </header>
    <main className="react-preview-main">
      <section className="react-preview-context" aria-label="Contexto da tela">
        <span className="eyebrow">MIGRAÇÃO GRADUAL</span>
        <strong>{portalNames[route.kind]}</strong>
        <span>{route.slug}</span>
      </section>
      <LegacyPortal route={route}/>
    </main>
  </>;
}
