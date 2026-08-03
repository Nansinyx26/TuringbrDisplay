import React from 'react';
import { Cloud, CloudOff, CloudCheck, AlertCircle, CheckCircle2 } from 'lucide-react';

const ICONES = {
  ok: CloudCheck,
  offline: CloudOff,
  erro: AlertCircle,
  aguardando: Cloud
};

const rotulo = (status, t) => {
  if (status === 'ok') return t.synced;
  if (status === 'offline') return 'Offline';
  if (status === 'erro') return 'Erro';
  if (status === 'aguardando') return 'Nuvem…';
  return t.saved;
};

// Selo do estado da nuvem, compartilhado pela Navbar e pela Sidebar.
export const SyncBadge = ({ sync, t, className = '' }) => {
  const Icone = ICONES[sync.status] || CheckCircle2;
  const quando = sync.timestamp ? ` · ${new Date(sync.timestamp).toLocaleTimeString('pt-BR')}` : '';

  return (
    <div
      className={`sync-status-badge sync-${sync.status} ${className}`.trim()}
      title={`${sync.mensagem}${quando}`}
    >
      <Icone size={14} className="sync-icon" />
      <span>{rotulo(sync.status, t)}</span>
    </div>
  );
};
