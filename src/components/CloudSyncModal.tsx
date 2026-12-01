import React from 'react';
import { useApp } from '../context/AppContext';
import { isActiveRecord } from '../lib/calculations';
import { describeSyncConflictVersions } from '../lib/syncQueue';
import {
  Cloud,
  RefreshCw,
  Database,
  UploadCloud,
  DownloadCloud,
  Clock,
  X,
  CheckCircle2,
  WifiOff,
  AlertTriangle,
  RotateCcw,
  Trash2,
  ShieldAlert,
} from 'lucide-react';

export const CloudSyncModal: React.FC = () => {
  const {
    isCloudSyncModalOpen,
    setIsCloudSyncModalOpen,
    data,
    isSyncing,
    isOnline,
    isFirestoreReady,
    lastCloudSync,
    pendingSyncOps,
    syncWithCloud,
    retryPendingSync,
    resolveSyncConflict,
    discardPendingOperation,
  } = useApp();

  if (!isCloudSyncModalOpen) return null;

  const conflictOps = pendingSyncOps.filter((op) => op.status === 'conflict');
  const failedOps = pendingSyncOps.filter((op) => op.status === 'failed');
  const retryableOps = pendingSyncOps.filter((op) => op.status !== 'conflict');
  const hasPending = pendingSyncOps.length > 0;

  const getStatusBadge = () => {
    if (conflictOps.length > 0) {
      return {
        label: `Conflicto (${conflictOps.length})`,
        pillClass: 'bg-rose-100 text-rose-800 border-rose-300',
        dotClass: 'bg-rose-600 animate-pulse',
      };
    }
    if (!isOnline) {
      return {
        label: hasPending ? `Sin Internet (${pendingSyncOps.length} pend.)` : 'Sin Internet (Solo local)',
        pillClass: 'bg-rose-100 text-rose-800 border-rose-200',
        dotClass: 'bg-rose-600',
      };
    }
    if (failedOps.length > 0) {
      return {
        label: `Error de sincronización (${failedOps.length})`,
        pillClass: 'bg-rose-100 text-rose-900 border-rose-300',
        dotClass: 'bg-rose-600 animate-pulse',
      };
    }
    if (!isFirestoreReady) {
      return {
        label: hasPending ? `Caché local (${pendingSyncOps.length} pend.)` : 'Solo caché local',
        pillClass: 'bg-amber-100 text-amber-900 border-amber-300',
        dotClass: 'bg-amber-600 animate-pulse',
      };
    }
    if (hasPending) {
      return {
        label: `Pendientes locales (${pendingSyncOps.length})`,
        pillClass: 'bg-amber-100 text-amber-900 border-amber-300',
        dotClass: 'bg-amber-600 animate-pulse',
      };
    }
    return {
      label: 'Conectado y Sincronizado',
      pillClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      dotClass: 'bg-emerald-600 animate-pulse',
    };
  };

  const statusBadge = getStatusBadge();

  const renderOpStatus = (status: string) => {
    switch (status) {
      case 'conflict':
        return (
          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold">
            Conflicto
          </span>
        );
      case 'failed':
        return (
          <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 border border-orange-200 text-[10px] font-bold">
            Fallida
          </span>
        );
      case 'syncing':
        return (
          <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-200 text-[10px] font-bold">
            Enviando...
          </span>
        );
      default:
        return (
          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200 text-[10px] font-bold">
            Pendiente
          </span>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-5 space-y-4 border border-slate-200 animate-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
        {/* Encabezado */}
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-xs">
              {isOnline ? <Cloud className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="font-black text-gray-900 text-base">
                Sincronización y Recuperación
              </h3>
              <p className="text-xs text-gray-500">
                Firebase Firestore • Cola persistente verificable
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsCloudSyncModalOpen(false)}
            className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
            aria-label="Cerrar ventana"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Estado real del Servidor vs Datos Locales */}
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-600 font-semibold flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-amber-700" />
              Estado real:
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${statusBadge.pillClass}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusBadge.dotClass}`}></span>
              {statusBadge.label}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-600 font-semibold flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              Última confirmación en la nube:
            </span>
            <span className="font-bold text-gray-800">
              {lastCloudSync
                ? lastCloudSync.toLocaleTimeString('es-CU', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  }) +
                  ' (' +
                  lastCloudSync.toLocaleDateString('es-CU') +
                  ')'
                : 'Sin confirmación aún'}
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/60">
            <span className="text-gray-600 font-semibold">Fuente y versión oficial:</span>
            <span className="font-semibold text-gray-800 truncate max-w-[260px]">
              {data.meta?.datosVersion || '2026.11.28-oficial'} •{' '}
              {data.meta?.fuenteOficial || 'Firebase Firestore'}
            </span>
          </div>

          <div className="pt-2 border-t border-slate-200/60 grid grid-cols-4 gap-2 text-center text-[11px]">
            <div className="bg-white p-1.5 rounded-lg border border-slate-200">
              <span className="text-gray-500 block text-[10px]">Ventas</span>
              <span className="font-black text-amber-700 text-xs">{data.ventas.filter(isActiveRecord).length}</span>
            </div>
            <div className="bg-white p-1.5 rounded-lg border border-slate-200">
              <span className="text-gray-500 block text-[10px]">Producción</span>
              <span className="font-black text-amber-700 text-xs">{data.produccion.filter(isActiveRecord).length}</span>
            </div>
            <div className="bg-white p-1.5 rounded-lg border border-slate-200">
              <span className="text-gray-500 block text-[10px]">Gastos</span>
              <span className="font-black text-amber-700 text-xs">{data.gastos.filter(isActiveRecord).length}</span>
            </div>
            <div className="bg-white p-1.5 rounded-lg border border-slate-200">
              <span className="text-gray-500 block text-[10px]">Facturas</span>
              <span className="font-black text-amber-700 text-xs">{(data.facturas || []).filter(isActiveRecord).length}</span>
            </div>
          </div>
        </div>

        {/* Diferenciación clara: datos confirmados vs datos locales sin confirmar */}
        {conflictOps.length > 0 ? (
          <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl flex items-start gap-2.5 text-xs text-rose-950">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              <strong>Conflicto detectado entre equipos:</strong> {conflictOps.length} operación(es)
              local(es) afectan registros que fueron modificados o eliminados en otro dispositivo. El
              sistema bloqueó la sobrescritura automática; elige qué versión conservar abajo.
            </p>
          </div>
        ) : hasPending || !isOnline || !isFirestoreReady ? (
          <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl flex items-start gap-2.5 text-xs text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              {hasPending ? (
                <>
                  <strong>Cambios solo en este navegador ({pendingSyncOps.length}):</strong> estas
                  operaciones están respaldadas en la cola persistente local, pero{' '}
                  <strong>aún no están confirmadas en Firestore</strong>. Se reintentarán
                  automáticamente al restablecer la conexión.
                </>
              ) : (
                <>
                  <strong>Modo local / sin confirmación remota:</strong> los datos visibles provienen
                  del almacenamiento local. Cualquier operación nueva quedará en cola hasta que vuelva
                  Internet y Firestore confirme la escritura.
                </>
              )}
            </p>
          </div>
        ) : (
          <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl flex items-start gap-2.5 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <p className="text-[11px] leading-relaxed">
              <strong>Todos los datos visibles están confirmados en Firebase Firestore:</strong> no
              existen operaciones pendientes sin sincronizar en este navegador.
            </p>
          </div>
        )}

        {/* Cola Persistente de Operaciones Pendientes y Conflictos */}
        {hasPending && (
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-black text-gray-900 text-xs">
                Cola persistente ({pendingSyncOps.length})
              </h4>
              {retryableOps.length > 0 && (
                <button
                  type="button"
                  onClick={() => retryPendingSync()}
                  disabled={!isOnline || isSyncing}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <RotateCcw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                  <span>Reintentar cola</span>
                </button>
              )}
            </div>

            <div className="space-y-2 max-h-52 overflow-y-auto pr-0.5">
              {pendingSyncOps.map((op) => (
                <div
                  key={op.id}
                  className={`p-2.5 rounded-lg border bg-white space-y-1.5 text-[11px] ${
                    op.status === 'conflict'
                      ? 'border-rose-300 bg-rose-50/40'
                      : op.status === 'failed'
                      ? 'border-orange-300'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900 truncate">{op.label}</p>
                      <p className="text-[10px] text-gray-500">
                        {new Date(op.createdAt).toLocaleString('es-CU', {
                          hour: '2-digit',
                          minute: '2-digit',
                          day: '2-digit',
                          month: '2-digit',
                        })}{' '}
                        • Intentos: {op.attempts}
                      </p>
                    </div>
                    {renderOpStatus(op.status)}
                  </div>

                  {op.conflictInfo?.reason && (
                    <div className="space-y-1.5">
                      <p className="text-[10px] text-rose-800 bg-rose-50 border border-rose-200 rounded p-1.5">
                        {op.conflictInfo.reason}
                      </p>
                      {(() => {
                        const cmp = describeSyncConflictVersions(op);
                        return (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px]">
                            <div className="bg-amber-50 border border-amber-200 rounded p-1.5">
                              <span className="font-bold text-amber-900 block">Tu versión local ({op.actorEmail})</span>
                              <span className="text-amber-950">{cmp.localSummary}</span>
                            </div>
                            <div className="bg-sky-50 border border-sky-200 rounded p-1.5">
                              <span className="font-bold text-sky-900 block">
                                Versión en Firestore
                                {op.conflictInfo?.remoteUpdatedBy ? ` (${op.conflictInfo.remoteUpdatedBy})` : ''}
                              </span>
                              <span className="text-sky-950">{cmp.remoteSummary}</span>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {op.lastError && op.status !== 'conflict' && (
                    <p className="text-[10px] text-orange-800 bg-orange-50 border border-orange-200 rounded p-1.5">
                      {op.lastError}
                    </p>
                  )}

                  {op.status === 'conflict' ? (
                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => resolveSyncConflict(op.id, 'keep_remote')}
                        disabled={isSyncing}
                        className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded font-bold text-[10px] cursor-pointer"
                      >
                        Usar versión del servidor
                      </button>
                      <button
                        type="button"
                        onClick={() => resolveSyncConflict(op.id, 'force_local')}
                        disabled={!isOnline || isSyncing}
                        className="px-2 py-1 bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white rounded font-bold text-[10px] cursor-pointer"
                      >
                        Sobrescribir con mi cambio local
                      </button>
                    </div>
                  ) : (
                    <div className="flex justify-end pt-0.5">
                      <button
                        type="button"
                        onClick={() => discardPendingOperation(op.id)}
                        disabled={isSyncing}
                        className="px-2 py-0.5 text-gray-500 hover:text-rose-700 hover:bg-rose-50 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                        title="Descarta esta operación local y recarga el registro desde Firestore"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Descartar y recargar servidor</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Acciones de Sincronización Manual */}
        <div className="space-y-3">
          <div className="p-3.5 bg-amber-50/60 border border-amber-200/70 rounded-xl flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h4 className="font-black text-gray-900 text-xs flex items-center gap-1.5">
                <DownloadCloud className="w-4 h-4 text-amber-700" />
                Actualizar desde Firestore
              </h4>
              <p className="text-[11px] text-gray-600 leading-normal">
                {hasPending
                  ? 'Bloqueado mientras existan cambios locales o conflictos pendientes para evitar sobrescrituras silenciosas.'
                  : 'Fuerza una lectura directa del servidor de Firestore para verificar los registros más recientes.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => syncWithCloud('pull')}
              disabled={isSyncing || !isOnline || conflictOps.length > 0}
              className="px-3 py-2 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 disabled:opacity-50 text-white font-bold rounded-lg text-xs shrink-0 flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Cargando...' : 'Actualizar'}</span>
            </button>
          </div>

          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h4 className="font-black text-gray-900 text-xs flex items-center gap-1.5">
                <UploadCloud className="w-4 h-4 text-slate-700" />
                Respaldar vista actual en Firestore
              </h4>
              <p className="text-[11px] text-gray-600 leading-normal">
                Sube el estado completo en pantalla a Firestore y limpia la cola pendiente (recuperación completa).
              </p>
            </div>
            <button
              type="button"
              onClick={() => syncWithCloud('push')}
              disabled={isSyncing || !isOnline}
              className="px-3 py-2 bg-slate-800 hover:bg-slate-900 active:bg-black disabled:opacity-50 text-white font-bold rounded-lg text-xs shrink-0 flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Subir</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={() => setIsCloudSyncModalOpen(false)}
            className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-lg transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
