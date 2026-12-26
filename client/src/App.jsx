import {resolvePortal} from './services/navigation/resolve-portal.js';
import LegacyPortal from './components/legacy/LegacyPortal.jsx';
import CustomerOrderingPage from './pages/customer/CustomerOrderingPage.jsx';
import StaffPortal from './pages/team/StaffPortal.jsx';
import QrEntryPage from './pages/customer/QrEntryPage.jsx';
import RestaurantLandingPage from './pages/customer/RestaurantLandingPage.jsx';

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
  if(route.kind==='staff'||route.kind==='manager')return <StaffPortal route={route}/>;
  if(route.kind==='home')return <RestaurantLandingPage route={route}/>;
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
