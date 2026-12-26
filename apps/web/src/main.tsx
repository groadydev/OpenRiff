import '@fontsource-variable/figtree';
import { createRoot } from 'react-dom/client';
import { studio } from './studio';
import './ui/style.css';
import { App } from './ui/App';

// Handy for debugging from the console.
Object.assign(window, { openriff: studio });

createRoot(document.getElementById('root')!).render(<App />);
studio.init().catch((e) => {
  console.error(e);
  studio.toast(e instanceof Error ? e.message : String(e), true);
});
