import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/comunidade.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'

// AuthProvider envolve tudo, mas não impõe login: sem VITE_API_URL ele nem
// tenta rede, e o painel segue funcionando 100% offline como sempre funcionou.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
