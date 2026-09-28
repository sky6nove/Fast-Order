import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {installTenantFetchInterceptor} from './utils/tenantClient';
import App from './App.tsx';
import './index.css';
import 'leaflet/dist/leaflet.css';

installTenantFetchInterceptor();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
