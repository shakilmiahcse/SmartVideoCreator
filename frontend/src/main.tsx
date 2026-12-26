import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { SweetAlertProvider } from './components/ui/SweetAlert.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SweetAlertProvider>
      <App />
    </SweetAlertProvider>
  </StrictMode>
);
