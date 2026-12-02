import React from 'react';
import {
  AlertTriangle,
  WifiOff,
  RefreshCw,
  Cloud,
  CheckCircle2,
} from 'lucide-react';
import { PendingSyncOperation } from '../../lib/syncQueue';

interface SyncStatusBadgeProps {
  pendingSyncOps: PendingSyncOperation[];
  isOnline: boolean;
  isFirestoreReady: boolean;
  isSyncing: boolean;
  lastCloudSync: Date | null;
  onOpenModal: () => void;
}

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({
  pendingSyncOps,
  isOnline,
  isFirestoreReady,
  isSyncing,
  lastCloudSync,
  onOpenModal,
}) => {
  const conflictCount = pendingSyncOps.filter((op) => op.status === 'conflict').length;
  const failedCount = pendingSyncOps.filter((op) => op.status === 'failed').length;
  const pendingCount = pendingSyncOps.length;

  return (
    <button
      type="button"
      onClick={onOpenModal}
      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
        conflictCount > 0 || failedCount > 0
          ? 'text-rose-900 bg-rose-50 hover:bg-rose-100 border-rose-300'
          : pendingCount > 0 || !isOnline || !isFirestoreReady
          ? 'text-amber-950 bg-amber-100 hover:bg-amber-200/80 border-amber-300'
          : 'text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
      }`}
      title={
        conflictCount > 0
          ? `${conflictCount} conflicto(s) entre equipos pendiente(s) de resolver`
          : failedCount > 0
          ? `${failedCount} operación(es) con error al sincronizar con Firestore`
          : pendingCount > 0
          ? `${pendingCount} operación(es) local(es) pendiente(s) de confirmar en Firestore`
          : !isOnline
          ? 'Sin conexión a Internet — trabajando en almacenamiento local'
          : !isFirestoreReady
          ? 'Mostrando caché local — verificando conexión con Firestore'
          : lastCloudSync
          ? `Sincronizado con Firestore (${lastCloudSync.toLocaleTimeString('es-CU')})`
          : 'Sincronización con Firebase Firestore'
      }
    >
      {conflictCount > 0 || failedCount > 0 ? (
        <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
      ) : !isOnline ? (
        <WifiOff className="w-3.5 h-3.5 text-amber-800" />
      ) : isSyncing ? (
        <RefreshCw className="w-3.5 h-3.5 text-amber-700 animate-spin" />
      ) : pendingCount > 0 || !isFirestoreReady ? (
        <Cloud className="w-3.5 h-3.5 text-amber-700" />
      ) : (
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
      )}
      <span className="hidden sm:inline">
        {conflictCount > 0
          ? `Conflicto (${conflictCount})`
          : failedCount > 0
          ? `Error sync (${failedCount})`
          : pendingCount > 0 && !isOnline
          ? `Local • ${pendingCount} pend.`
          : pendingCount > 0
          ? `Pendiente (${pendingCount})`
          : !isOnline
          ? 'Sin conexión'
          : isSyncing
          ? 'Sincronizando...'
          : !isFirestoreReady
          ? 'Caché local'
          : 'Sincronizado'}
      </span>
    </button>
  );
};
