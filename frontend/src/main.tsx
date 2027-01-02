import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { ClientShareReviewPage } from './components/ClientShareReviewPage.tsx';
import { SweetAlertProvider } from './components/ui/SweetAlert.tsx';

const shareMatch = window.location.pathname.match(/^\/share\/([^/]+)/);
const publicShareToken = shareMatch ? decodeURIComponent(shareMatch[1]) : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {publicShareToken ? (
      <ClientShareReviewPage token={publicShareToken} />
    ) : (
      <SweetAlertProvider>
        <App />
      </SweetAlertProvider>
    )}
  </StrictMode>
);
