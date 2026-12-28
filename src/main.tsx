import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerBuiltinModules } from '@/modules';
import { App } from './App';
import './index.css';

registerBuiltinModules();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
