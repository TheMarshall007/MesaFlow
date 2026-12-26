import {ModalProvider} from './components/ui/ModalProvider.jsx';
import {resolvePortal} from './services/navigation/resolve-portal.js';
import CustomerOrderingPage from './pages/customer/CustomerOrderingPage.jsx';
import StaffPortal from './pages/team/StaffPortal.jsx';
import QrEntryPage from './pages/customer/QrEntryPage.jsx';
import RestaurantLandingPage from './pages/customer/RestaurantLandingPage.jsx';
import InviteActivationPage from './pages/team/InviteActivationPage.jsx';

function AppRoutes(){
  const route=resolvePortal(window.location);
  if(route.kind==='invite')return <InviteActivationPage slug={route.slug} token={route.token}/>;
  if(route.kind==='customer')return <CustomerOrderingPage route={route}/>;
  if(route.kind==='tableCustomer'||route.kind==='cardCustomer')return <QrEntryPage route={route}/>;
  if(route.kind==='staff'||route.kind==='manager')return <StaffPortal route={route}/>;
  if(route.kind==='home')return <RestaurantLandingPage route={route}/>;
  return <RestaurantLandingPage route={{kind:'home',slug:route.slug}}/>;
}

export default function App(){return <ModalProvider><AppRoutes/></ModalProvider>;}
