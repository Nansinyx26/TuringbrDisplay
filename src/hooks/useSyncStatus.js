import { useState, useEffect } from 'react';
import { CloudSync } from '../services/CloudSync';

// Estado real da sincronização com o MongoDB (via API do .env).
// Navbar e Sidebar mostram o mesmo selo, então o listener mora aqui.
export function useSyncStatus() {
  const [sync, setSync] = useState(() => CloudSync.estadoAtual());

  useEffect(() => {
    const handleDbSynced = (e) => setSync(e.detail);
    window.addEventListener('db-synced', handleDbSynced);
    return () => window.removeEventListener('db-synced', handleDbSynced);
  }, []);

  return sync;
}
