import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const root = createRoot(document.getElementById('root')!);

// Without the Supabase settings (the .env file) the app cannot start. Say so on screen
// instead of leaving a blank white page.
if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
  root.render(
    <div style={{ maxWidth: 520, margin: '15vh auto', padding: 24, fontFamily: 'system-ui, sans-serif', lineHeight: 1.5 }}>
      <h1 style={{ fontSize: 20, marginBottom: 8 }}>The app settings are missing</h1>
      <p>The file named <b>.env</b> was not found in the project folder. It must be next to package.json and contain these two lines:</p>
      <pre style={{ background: '#f1f5f9', padding: 12, borderRadius: 8, overflowX: 'auto' }}>{'VITE_SUPABASE_URL=...\nVITE_SUPABASE_ANON_KEY=...'}</pre>
      <p>After you add it, stop the app and run <b>npm run dev</b> again.</p>
    </div>
  );
} else {
  Promise.all([import('./App.tsx'), import('./components/ErrorBoundary'), import('./lib/errors')]).then(([{ default: App }, { default: ErrorBoundary }, { reportError }]) => {
    window.addEventListener('error', (e) => reportError(e.error ?? e.message, 'window.onerror'));
    window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'unhandledrejection'));
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>
    );
  });
}
