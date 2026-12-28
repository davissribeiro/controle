import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerBuiltinModules } from '@/modules';
import { registerPwaServiceWorker } from '@/core/platform/pwa';
import { App } from './App';
import './index.css';

registerBuiltinModules();
registerPwaServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
