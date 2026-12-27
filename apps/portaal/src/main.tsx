// Als eerste: Zod leest de instelling bij het aanmaken van elk schema.
import './zod-zonder-jit';
import '@uitvoeringsplatform/design-system/thema.css';
import './portaal.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { herlaadUitDeTerugcache } from './terugcache';

herlaadUitDeTerugcache(window);

const wortel = document.getElementById('root');
if (!wortel) {
  throw new Error('Element #root ontbreekt in index.html');
}

createRoot(wortel).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
