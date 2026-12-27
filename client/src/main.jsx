import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.jsx';
import '../../public/styles.css';
import '../../public/features/kitchen/kitchen.css';
import '../../public/features/team/team.css';
import '../../public/landing/landing.css';
import './styles/app.css';
import './styles/customer/customer.css';
import './styles/customer/customer-experience.css';
import './styles/customer/landing.css';
import './styles/kitchen/kitchen-react.css';
import './styles/team-shell.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
