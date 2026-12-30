import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { initPwaInstallCapture } from './lib/pwaInstall'

initPwaInstallCapture()

createRoot(document.getElementById("root")!).render(
  <App />
);
