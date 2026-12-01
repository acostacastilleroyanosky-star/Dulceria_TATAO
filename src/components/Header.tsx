import React, { useState, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { ImportAnalysisResult } from '../lib/dataIntegrity';
import { PuntoRestauracionSnapshot, RestorationAuditReport } from '../types';
import {
  Menu,
  LogOut,
  User as UserIcon,
  HardDrive,
  Download,
  Upload,
  X,
  Check,
  Cloud,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  History,
  WifiOff,
  CheckCircle2,
  RotateCcw,
  FileCheck2,
} from 'lucide-react';

interface HeaderProps {
  onOpenMobileSidebar: () => void;
  row1RightAction?: React.ReactNode;
  row2Content?: React.ReactNode;
}

const MODULE_INFO: Record<string, { title: string; desc: string }> = {
  Panel: {
    title: 'PANEL CONTABLE',
    desc: 'Resumen de operaciones, reparto y conciliación',
  },
  Producción: {
    title: 'PRODUCCIÓN',
    desc: 'Registro diario de lotes elaborados',
  },
  Ventas: {
    title: 'VENTAS',
    desc: 'Control de vales y despachos por cliente',
  },
  Facturación: {
    title: 'FACTURACIÓN',
    desc: 'Emisión de facturas y envío por WhatsApp',
  },
  Gastos: {
    title: 'GASTOS',
    desc: 'Control de egresos, compras y salarios',
  },
  Caja: {
    title: 'CAJA',
    desc: 'Control de arqueos, liquidaciones de caja y repartos de ganancia',
  },
  Almacén: {
    title: 'ALMACÉN',
    desc: 'Inventario de materias primas y tarjetas de estiba',
  },
  Precios: {
    title: 'PRECIOS',
    desc: 'Tarifas de venta, costos y parámetros de ganancia',
  },
  Clientes: {
    title: 'CLIENTES',
    desc: 'Directorio de clientes habituales y particulares',
  },
  Productos: {
    title: 'PRODUCTOS',
    desc: 'Catálogo de dulces y vigencias de precios',
  },
  Materiales: {
    title: 'MATERIALES',
    desc: 'Materias primas e insumos para el cálculo de costos de recetas',
  },
  Recetas: {
    title: 'RECETAS',
    desc: 'Fórmulas de producción, costeo por porción y rendimientos',
  },
  Alertas: {
    title: 'ALERTAS',
    desc: 'Control de conciliaciones, mermas e incidencias operativas',
  },
  Estudio: {
    title: 'ESTUDIO CONTABLE',
    desc: 'Comparativa independiente de estudio frente al cálculo oficial (solo consulta)',
  },
  Ajustes: {
    title: 'AJUSTES',
    desc: 'Configuración general del sistema y cuentas de acceso',
  },
  Usuarios: {
    title: 'USUARIOS',
    desc: 'Cuentas de Gmail autorizadas y roles de acceso',
  },
};

export const Header: React.FC<HeaderProps> = ({
  onOpenMobileSidebar,
  row1RightAction,
  row2Content,
}) => {
  const {
    data,
    currentModule,
    exportBackup,
    analyzeBackup,
    importBackup,
    restoreSafetyBackup,
    getLatestSafetyBackup,
    backupHistory,
    createManualSnapshot,
    restoreSnapshotById,
    isSyncing,
    isOnline,
    isFirestoreReady,
    lastCloudSync,
    pendingSyncOps,
    setIsCloudSyncModalOpen,
    currentUserRole,
  } = useApp();
  const { user, signInWithGoogle, signOut } = useAuth();
  const conflictCount = pendingSyncOps.filter((op) => op.status === 'conflict').length;
  const failedCount = pendingSyncOps.filter((op) => op.status === 'failed').length;
  const pendingCount = pendingSyncOps.length;
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(false);
  const [importStatus, setImportStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [confirmOverwriteChecked, setConfirmOverwriteChecked] = useState<boolean>(false);
  const [restorationReport, setRestorationReport] = useState<RestorationAuditReport | null>(null);
  const [safetyBackup, setSafetyBackup] = useState<PuntoRestauracionSnapshot | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    content: string;
    fileName: string;
    analysis: ImportAnalysisResult;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const canRestoreBackup = !user || !currentUserRole || currentUserRole === 'Administrador';

  const downloadJsonSnapshot = (jsonText: string, fileName: string) => {
    try {
      const blob = new Blob([jsonText], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Error descargando respaldo previo', err);
    }
  };

  const handleOpenBackupModal = () => {
    setIsBackupModalOpen(true);
    setImportStatus(null);
    setPendingImport(null);
    setRestorationReport(null);
    setConfirmOverwriteChecked(false);
    setSafetyBackup(getLatestSafetyBackup());
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const analysis = analyzeBackup(content, file.name);
        if (!analysis.ok) {
          setPendingImport(null);
          setRestorationReport(null);
          setImportStatus({
            ok: false,
            msg: analysis.fatalErrors[0] || 'El archivo no contiene un formato de datos válido.',
          });
          return;
        }
        setImportStatus(null);
        setRestorationReport(null);
        setConfirmOverwriteChecked(false);
        setPendingImport({ content, fileName: file.name, analysis });
      } catch {
        setPendingImport(null);
        setImportStatus({ ok: false, msg: 'Error leyendo el archivo JSON.' });
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmImport = () => {
    if (!pendingImport || !confirmOverwriteChecked) return;
    const res = importBackup(pendingImport.content, {
      confirmed: true,
      fileName: pendingImport.fileName,
      source: pendingImport.analysis.metadata.source,
    });
    if (res.ok) {
      setPendingImport(null);
      setConfirmOverwriteChecked(false);
      setImportStatus({ ok: true, msg: res.message });
      if (res.report) {
        setRestorationReport(res.report);
      }
      setSafetyBackup(getLatestSafetyBackup());
    } else {
      setImportStatus({ ok: false, msg: res.message });
    }
  };

  const handleRollbackSafetyBackup = () => {
    const res = restoreSafetyBackup();
    if (res.ok) {
      setPendingImport(null);
      setConfirmOverwriteChecked(false);
      setImportStatus({ ok: true, msg: 'Se revirtió la base al respaldo automático previo.' });
      if (res.report) {
        setRestorationReport(res.report);
      }
      setSafetyBackup(getLatestSafetyBackup());
    } else {
      setImportStatus({ ok: false, msg: res.message });
    }
  };

  const handleRestoreFromHistory = (snapshotId: string) => {
    const res = restoreSnapshotById(snapshotId);
    if (res.ok) {
      setPendingImport(null);
      setConfirmOverwriteChecked(false);
      setImportStatus({ ok: true, msg: 'Respaldo del historial restaurado y verificado correctamente.' });
      if (res.report) {
        setRestorationReport(res.report);
      }
      setSafetyBackup(getLatestSafetyBackup());
    } else {
      setImportStatus({ ok: false, msg: res.message });
    }
  };

  const info = MODULE_INFO[currentModule] || {
    title: currentModule.toUpperCase(),
    desc: '',
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-gray-200 shadow-xs">
      {/* Renglón 1: Hamburguesa + Título identificativo en mayúsculas + descripción breve al lado con letra diferenciada + acciones nivel módulo */}
      <div className="h-12 px-3 sm:px-4 flex items-center justify-between gap-2 border-b border-gray-100">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="md:hidden p-1.5 -ml-1 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors"
            aria-label="Abrir menú de navegación"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex flex-col justify-center gap-0 min-w-0">
            <h1 className="text-xs sm:text-sm font-black text-gray-900 tracking-wide leading-[1.15] truncate">
              {info.title}
            </h1>
            {info.desc && (
              <span className="text-[11px] text-gray-600 italic font-medium leading-[1.15] truncate hidden sm:block">
                {info.desc}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {row1RightAction}

          {/* Botón de Sincronización y Estado Real en la Nube */}
          <button
            type="button"
            onClick={() => setIsCloudSyncModalOpen(true)}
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

          {/* Botón de Gestión de Respaldos */}
          <button
            type="button"
            onClick={handleOpenBackupModal}
            className="flex items-center gap-1.5 px-2.5 py-1 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md text-xs font-semibold border border-slate-200 transition-colors"
            title="Descargar o restaurar respaldo de datos"
          >
            <HardDrive className="w-3.5 h-3.5 text-amber-700" />
            <span className="hidden sm:inline">Respaldos</span>
          </button>

          {user ? (
            <div className="flex items-center gap-1.5 bg-slate-100 pl-2 pr-1.5 py-1 rounded-full border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-700 max-w-[100px] truncate hidden sm:inline">
                {user.displayName || user.email?.split('@')[0]}
              </span>
              {currentUserRole && (
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${
                    currentUserRole === 'Administrador'
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : currentUserRole === 'Operador'
                      ? 'bg-blue-100 text-blue-900 border-blue-300'
                      : 'bg-stone-200 text-stone-800 border-stone-300'
                  }`}
                  title={`Rol del usuario: ${currentUserRole}`}
                >
                  {currentUserRole}
                </span>
              )}
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt="Usuario"
                  className="w-5 h-5 rounded-full object-cover"
                />
              ) : (
                <div className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center text-[10px] font-bold">
                  {(user.displayName || user.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <button
                type="button"
                onClick={() => signOut()}
                className="p-1 text-slate-400 hover:text-rose-600 rounded-full hover:bg-slate-200 transition-colors"
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-xs font-semibold border border-slate-200 transition-colors"
              title="Iniciar sesión con Google"
            >
              <UserIcon className="w-3.5 h-3.5 text-amber-600" />
              <span className="hidden sm:inline">Acceder</span>
            </button>
          )}
        </div>
      </div>

      {/* Renglón 2: Filtros específicos del módulo + botón de acción principal verde. Si no tiene filtros, se oculta */}
      {row2Content && (
        <div className="px-3 sm:px-4 py-2 bg-slate-50 flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 text-xs">
          {row2Content}
        </div>
      )}

      {/* Modal de Gestión de Respaldos */}
      {isBackupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full p-5 space-y-4 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-amber-100 flex items-center justify-center text-amber-800">
                  <HardDrive className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">Gestión de Respaldos y Recuperación</h3>
                  <p className="text-[11px] text-gray-500">
                    Versión activa: <span className="font-semibold text-gray-700">{data.meta?.datosVersion || 'Oficial'}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsBackupModalOpen(false);
                  setPendingImport(null);
                  setRestorationReport(null);
                  setConfirmOverwriteChecked(false);
                }}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {importStatus && (
              <div
                className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${
                  importStatus.ok ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {importStatus.ok ? (
                  <Check className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                )}
                <span>{importStatus.msg}</span>
              </div>
            )}

            {pendingImport ? (
              <div className="space-y-3 text-xs">
                {/* 1. Validación estructural y comparación de versiones */}
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-bold text-gray-900 truncate">{pendingImport.fileName}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-200 text-[10px] font-bold text-emerald-800">
                      Estructura JSON Válida ({pendingImport.analysis.structureValidation.collectionsFound.length} secciones)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-white p-2 rounded border border-slate-200">
                      <div className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">
                        Archivo entrante
                      </div>
                      <div className="font-bold text-gray-900">
                        v. {pendingImport.analysis.versionComparison.archivoVersion}
                      </div>
                      <div className="text-[10px] text-gray-500">
                        Fecha máx.: {pendingImport.analysis.dateComparison.incomingMaxFecha || '—'} • Hash:{' '}
                        <span className="font-mono">{pendingImport.analysis.versionComparison.archivoHash.slice(0, 8)}</span>
                      </div>
                    </div>
                    <div className="bg-white p-2 rounded border border-slate-200">
                      <div className="text-[10px] uppercase tracking-wider text-gray-400 font-semibold">
                        Base activa actual
                      </div>
                      <div className="font-bold text-gray-900">
                        v. {pendingImport.analysis.versionComparison.activaVersion}
                      </div>
                      <div className="text-[10px] text-gray-500">
                        Fecha máx.: {pendingImport.analysis.dateComparison.currentMaxFecha || '—'} • Hash:{' '}
                        <span className="font-mono">{pendingImport.analysis.versionComparison.activaHash.slice(0, 8)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Resumen numérico: Agregados / Modificados / Omitidos */}
                  <div className="grid grid-cols-3 gap-2 pt-0.5 text-center">
                    <div className="bg-emerald-50 border border-emerald-200 rounded p-2">
                      <span className="block text-[10px] font-semibold text-emerald-700">Agregados</span>
                      <span className="text-sm font-black text-emerald-900">
                        +{pendingImport.analysis.summaryDiff.totalAgregados}
                      </span>
                    </div>
                    <div className="bg-sky-50 border border-sky-200 rounded p-2">
                      <span className="block text-[10px] font-semibold text-sky-700">Modificados</span>
                      <span className="text-sm font-black text-sky-900">
                        ~{pendingImport.analysis.summaryDiff.totalModificados}
                      </span>
                    </div>
                    <div
                      className={`border rounded p-2 ${
                        pendingImport.analysis.summaryDiff.totalOmitidos > 0
                          ? 'bg-rose-50 border-rose-300 text-rose-900'
                          : 'bg-white border-slate-200 text-gray-700'
                      }`}
                    >
                      <span className="block text-[10px] font-semibold">Omitidos / Sustituidos</span>
                      <span className="text-sm font-black">
                        -{pendingImport.analysis.summaryDiff.totalOmitidos}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Desglose por colección */}
                <div className="border border-slate-200 rounded-lg overflow-hidden">
                  <div className="bg-slate-100 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    Contenido que será sustituido por colección
                  </div>
                  <div className="max-h-40 overflow-y-auto">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-slate-50 border-b border-slate-200 text-[10px] text-gray-500">
                        <tr>
                          <th className="py-1.5 px-2.5">Colección</th>
                          <th className="py-1.5 px-2 text-right">Actual</th>
                          <th className="py-1.5 px-2 text-right">Archivo</th>
                          <th className="py-1.5 px-2 text-right text-emerald-700">+Agr.</th>
                          <th className="py-1.5 px-2 text-right text-sky-700">~Mod.</th>
                          <th className="py-1.5 px-2.5 text-right text-rose-700">-Omit.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {pendingImport.analysis.detailedDiff
                          .filter((d) => d.totalActual > 0 || d.totalEntrante > 0)
                          .map((d) => (
                            <tr key={d.collection} className="hover:bg-slate-50">
                              <td className="py-1 px-2.5 font-medium text-gray-800">{d.label}</td>
                              <td className="py-1 px-2 text-right text-gray-600">{d.totalActual}</td>
                              <td className="py-1 px-2 text-right text-gray-600">{d.totalEntrante}</td>
                              <td className="py-1 px-2 text-right font-semibold text-emerald-700">
                                {d.agregados > 0 ? `+${d.agregados}` : '0'}
                              </td>
                              <td className="py-1 px-2 text-right font-semibold text-sky-700">
                                {d.modificados > 0 ? `~${d.modificados}` : '0'}
                              </td>
                              <td
                                className={`py-1 px-2.5 text-right font-bold ${
                                  d.omitidosOEliminados > 0 ? 'text-rose-700' : 'text-gray-400'
                                }`}
                              >
                                {d.omitidosOEliminados > 0 ? `-${d.omitidosOEliminados}` : '0'}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 3. Advertencias detalladas y muestras de registros omitidos */}
                {pendingImport.analysis.warnings.length > 0 ? (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 space-y-1.5">
                    <div className="font-bold flex items-center gap-1.5 text-xs">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Advertencias detectadas antes de sustituir</span>
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-[11px]">
                      {pendingImport.analysis.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                    {pendingImport.analysis.missingFromIncoming.length > 0 && (
                      <div className="pt-1.5 border-t border-amber-200/80 text-[10px] text-amber-950 space-y-0.5">
                        {pendingImport.analysis.missingFromIncoming.slice(0, 3).map((m) => (
                          <div key={m.collection}>
                            <strong>{m.label} ({m.missingCount} se omitirán):</strong>{' '}
                            {m.sampleMissing.join(' • ')}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center gap-2 text-[11px]">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Validación de integridad aprobada: sin duplicados ni registros omitidos.</span>
                  </div>
                )}

                {/* 4. Aviso de respaldo automático previo + Casilla de confirmación */}
                <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-sky-950 space-y-2">
                  <div className="text-[11px] flex items-center gap-1.5 font-medium">
                    <ShieldCheck className="w-4 h-4 text-sky-700 shrink-0" />
                    <span>
                      Al confirmar se guardará un <strong>respaldo automático previo</strong> de tu base actual para poder revertir en cualquier momento.
                    </span>
                  </div>
                  <label className="flex items-start gap-2 cursor-pointer select-none text-[11px] font-semibold text-gray-800">
                    <input
                      type="checkbox"
                      checked={confirmOverwriteChecked}
                      onChange={(e) => setConfirmOverwriteChecked(e.target.checked)}
                      className="mt-0.5 rounded border-gray-300 text-amber-700 focus:ring-amber-600"
                    />
                    <span>
                      Confirmo que revisé la versión, las diferencias y autorizo sustituir el contenido actual.
                    </span>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingImport(null);
                      setConfirmOverwriteChecked(false);
                    }}
                    className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-md"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={!confirmOverwriteChecked || !canRestoreBackup}
                    onClick={handleConfirmImport}
                    className={`px-3.5 py-1.5 text-white font-semibold rounded-md disabled:opacity-45 disabled:cursor-not-allowed ${
                      pendingImport.analysis.requiresExplicitConfirmation
                        ? 'bg-amber-700 hover:bg-amber-800'
                        : 'bg-emerald-700 hover:bg-emerald-800'
                    }`}
                  >
                    {pendingImport.analysis.requiresExplicitConfirmation
                      ? 'Respaldar y Sobrescribir'
                      : 'Respaldar e Importar'}
                  </button>
                </div>
              </div>
            ) : restorationReport ? (
              /* Vista posterior a la restauración: Informe completo + verificación + reversión */
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-900">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Verificación posterior a la restauración: APROBADA</span>
                    </div>
                    <span className="font-mono text-[10px] bg-white px-2 py-0.5 rounded border border-emerald-200">
                      #{restorationReport.verificacionPostRestauracion.hashDatos.slice(0, 8)}
                    </span>
                  </div>
                  <div className="text-[11px] text-emerald-800 flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      Versión aplicada: <strong>{restorationReport.versionEntrante}</strong>
                    </span>
                    <span>
                      Total verificado: <strong>{restorationReport.verificacionPostRestauracion.totalRegistros}</strong> registros
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center pt-1">
                    <div className="bg-white border border-emerald-200 rounded p-1.5">
                      <span className="block text-[10px] text-gray-500">Agregados</span>
                      <span className="font-black text-emerald-700">+{restorationReport.resumenTotales.totalAgregados}</span>
                    </div>
                    <div className="bg-white border border-emerald-200 rounded p-1.5">
                      <span className="block text-[10px] text-gray-500">Modificados</span>
                      <span className="font-black text-sky-700">~{restorationReport.resumenTotales.totalModificados}</span>
                    </div>
                    <div className="bg-white border border-emerald-200 rounded p-1.5">
                      <span className="block text-[10px] text-gray-500">Omitidos</span>
                      <span className="font-black text-rose-700">-{restorationReport.resumenTotales.totalOmitidos}</span>
                    </div>
                  </div>
                </div>

                {/* Desglose del informe */}
                <div className="border border-slate-200 rounded-lg overflow-hidden max-h-40 overflow-y-auto">
                  <table className="w-full text-[11px] text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] text-gray-500">
                      <tr>
                        <th className="py-1.5 px-2.5">Colección</th>
                        <th className="py-1.5 px-2 text-right text-emerald-700">Agregados</th>
                        <th className="py-1.5 px-2 text-right text-sky-700">Modificados</th>
                        <th className="py-1.5 px-2.5 text-right text-rose-700">Omitidos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {restorationReport.desgloseColecciones
                        .filter((d) => d.agregados > 0 || d.modificados > 0 || d.omitidosOEliminados > 0)
                        .map((d) => (
                          <tr key={d.collection}>
                            <td className="py-1 px-2.5 font-medium text-gray-800">{d.label}</td>
                            <td className="py-1 px-2 text-right font-semibold text-emerald-700">+{d.agregados}</td>
                            <td className="py-1 px-2 text-right font-semibold text-sky-700">~{d.modificados}</td>
                            <td className="py-1 px-2.5 text-right font-semibold text-rose-700">-{d.omitidosOEliminados}</td>
                          </tr>
                        ))}
                      {restorationReport.desgloseColecciones.every(
                        (d) => d.agregados === 0 && d.modificados === 0 && d.omitidosOEliminados === 0
                      ) && (
                        <tr>
                          <td colSpan={4} className="py-2 px-3 text-center text-gray-500">
                            Sin diferencias respecto al estado anterior.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Respaldo automático previo y opción de revertir */}
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] text-gray-600">
                    <div className="font-bold text-gray-800">Punto de restauración previo guardado</div>
                    <div className="font-mono text-[10px] text-gray-500">ID: {restorationReport.respaldoPrevioId}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {restorationReport.respaldoPrevioJson && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadJsonSnapshot(
                            restorationReport.respaldoPrevioJson!,
                            `respaldo-previo-${restorationReport.timestamp.slice(0, 10)}.json`
                          )
                        }
                        className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-md font-semibold flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Descargar previo</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleRollbackSafetyBackup}
                      className="px-2.5 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-md font-semibold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Deshacer Restauración</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs text-gray-600">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-gray-800 mb-0.5">Exportar Respaldo</h4>
                    <p className="text-gray-500 text-[11px]">
                      Descarga un JSON verificado con versión, fecha y huella de integridad.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={exportBackup}
                    className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-md font-semibold flex items-center gap-1.5 shrink-0 transition-colors shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descargar</span>
                  </button>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-gray-800 mb-0.5">Importar Respaldo</h4>
                    <p className="text-gray-500 text-[11px]">
                      {canRestoreBackup
                        ? 'Valida estructura, versiones y diferencias antes de respaldar y restaurar.'
                        : 'Solo disponible para usuarios con rol Administrador.'}
                    </p>
                  </div>
                  <div>
                    <input
                      type="file"
                      ref={fileInputRef}
                      accept=".json"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={!canRestoreBackup}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 disabled:opacity-45 disabled:cursor-not-allowed text-white rounded-md font-semibold flex items-center gap-1.5 shrink-0 transition-colors shadow-2xs"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Analizar JSON</span>
                    </button>
                  </div>
                </div>

                {safetyBackup && canRestoreBackup && (
                  <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-sky-950">
                      <div className="font-bold flex items-center gap-1.5">
                        <RotateCcw className="w-3.5 h-3.5 text-sky-700" />
                        <span>Último punto de restauración automático</span>
                      </div>
                      <div className="text-[10px] text-sky-800">
                        {safetyBackup.fecha.slice(0, 16).replace('T', ' ')} • v. {safetyBackup.version} ({safetyBackup.resumen.ventas} ventas)
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          downloadJsonSnapshot(
                            safetyBackup.snapshotJson,
                            `punto-restauracion-${safetyBackup.fecha.slice(0, 10)}.json`
                          )
                        }
                        className="px-2.5 py-1 bg-white hover:bg-sky-100 border border-sky-300 text-sky-900 rounded font-semibold text-[11px]"
                      >
                        Descargar
                      </button>
                      <button
                        type="button"
                        onClick={handleRollbackSafetyBackup}
                        className="px-2.5 py-1 bg-sky-700 hover:bg-sky-800 text-white rounded font-semibold text-[11px]"
                      >
                        Revertir
                      </button>
                    </div>
                  </div>
                )}

                <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between gap-3">
                  <div>
                    <h4 className="font-bold text-amber-900 mb-0.5 flex items-center gap-1.5">
                      <Cloud className="w-4 h-4 text-amber-700" />
                      Sincronización Firebase Firestore (Nube)
                    </h4>
                    <p className="text-gray-600 text-[11px]">
                      Fuente oficial: <strong className="text-amber-900">{data.meta?.fuenteOficial || 'Firebase Firestore'}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsBackupModalOpen(false);
                      setIsCloudSyncModalOpen(true);
                    }}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md font-semibold flex items-center gap-1.5 shrink-0 transition-colors shadow-2xs"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Gestionar</span>
                  </button>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-gray-800 text-[11px] flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-amber-700" />
                      <span>Historial de respaldos locales (automáticos y manuales)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const created = createManualSnapshot();
                        if (created) {
                          setImportStatus({
                            ok: true,
                            msg: `Punto de respaldo guardado (${created.hashDatos.slice(0, 8)}).`,
                          });
                        }
                      }}
                      className="px-2.5 py-1 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded font-semibold text-[10px] cursor-pointer"
                    >
                      Guardar punto ahora
                    </button>
                  </div>

                  {backupHistory.length > 0 ? (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                      {backupHistory.map((snap) => (
                        <div
                          key={snap.id}
                          className="text-[10px] text-gray-700 bg-white px-2.5 py-1.5 rounded border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-gray-900 truncate">
                              {snap.motivo} • v. {snap.version}
                            </div>
                            <div className="text-gray-500 font-mono">
                              {snap.fecha.slice(0, 16).replace('T', ' ')} • #{snap.hashDatos.slice(0, 8)} •{' '}
                              {snap.resumen.ventas}V / {snap.resumen.produccion}P / {snap.resumen.gastos}G
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                downloadJsonSnapshot(
                                  snap.snapshotJson,
                                  `respaldo-tatao-${snap.fecha.slice(0, 10)}-${snap.hashDatos.slice(0, 6)}.json`
                                )
                              }
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-semibold cursor-pointer"
                            >
                              Descargar
                            </button>
                            {canRestoreBackup && (
                              <button
                                type="button"
                                onClick={() => handleRestoreFromHistory(snap.id)}
                                className="px-2 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded font-semibold cursor-pointer"
                              >
                                Restaurar
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[10px] text-gray-500">
                      El sistema genera respaldos automáticos periódicos en este navegador en cuanto detecta cambios.
                    </p>
                  )}
                </div>

                {Array.isArray(data.meta?.historialImportaciones) && data.meta.historialImportaciones.length > 0 && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                    <div className="font-bold text-gray-800 text-[11px] flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-slate-500" />
                      <span>Trazabilidad de importaciones recientes</span>
                    </div>
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {data.meta.historialImportaciones.slice(0, 3).map((item) => (
                        <div key={item.id} className="text-[10px] text-gray-600 bg-white px-2 py-1 rounded border border-slate-200 flex items-center justify-between gap-2">
                          <span className="truncate">
                            <strong>{item.version}</strong> • {item.origen}
                          </span>
                          <span className="font-mono text-gray-500 shrink-0">
                            {item.fecha.slice(0, 10)} ({item.hashDatos.slice(0, 8)})
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-gray-100 text-xs">
              <button
                type="button"
                onClick={() => {
                  setIsBackupModalOpen(false);
                  setPendingImport(null);
                  setRestorationReport(null);
                  setConfirmOverwriteChecked(false);
                }}
                className="px-4 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-md transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
