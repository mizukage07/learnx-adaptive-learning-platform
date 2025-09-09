import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import './pdfjs-setup'
import { AuthProvider } from '@/auth/AuthProvider'
import AuthBootstrap from '@/auth/AuthBootstrap'

createRoot(document.getElementById("root")!).render(
  <AuthProvider>
    <AuthBootstrap />
    <App />
  </AuthProvider>
);
