import '@fontsource-variable/figtree';
import { createRoot } from 'react-dom/client';
import { assistant } from './ai/assistant';
import { studio } from './studio';
import './ui/style.css';
import { App } from './ui/App';
import { updates } from './updates';

// Handy for debugging from the console.
Object.assign(window, { openriff: studio, assistant });

createRoot(document.getElementById('root')!).render(<App />);
studio.init().then(() => { void updates.init(); return assistant.init(); }).catch((e) => {
  console.error(e);
  studio.toast(e instanceof Error ? e.message : String(e), true);
});
