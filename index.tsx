import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { hydrateHubFromServer, installLocalStorageSyncBridge } from './utils/hubSync';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

installLocalStorageSyncBridge();

async function mountApp() {
  // Hydrate shared SQLite collections before React reads initial localStorage state
  await hydrateHubFromServer({ timeoutMs: 1200 });

  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

void mountApp();
