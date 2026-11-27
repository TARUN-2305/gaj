import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Self-hosted, so the app renders with no network. One design per role across
// Latin, Devanagari and Kannada (see DESIGN.md).
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-tamma-2/600.css';
import '@fontsource/baloo-tamma-2/700.css';
import '@fontsource/hind/400.css';
import '@fontsource/hind/600.css';
import '@fontsource/hind-mysuru/400.css';
import '@fontsource/hind-mysuru/600.css';
import App from './App';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('root element missing');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
