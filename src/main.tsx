import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {installTenantFetchInterceptor} from './utils/tenantClient';
import {ErrorBoundary} from './components/ErrorBoundary';
import App from './App.tsx';
import './index.css';
import 'leaflet/dist/leaflet.css';

installTenantFetchInterceptor();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
