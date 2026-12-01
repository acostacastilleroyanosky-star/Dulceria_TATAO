import React, { createContext, useContext, useState, useEffect, useMemo, useRef, ReactNode } from 'react';
import initialJson from '../data/datos_tatao.json';
import {
  AppData,
  ModuleName,
  ProduccionLote,
  VentaVale,
  GastoItem,
  AlmacenItem,
  Cliente,
  Producto,
  FacturaItem,
  RepartoSemanal,
  JustificacionDiferencia,
  Receta,
  UsuarioAutorizado,
  MetaConfig,
  ImportTraceRecord,
  HistorialAuditoriaItem,
  PuntoRestauracionSnapshot,
  RestorationAuditReport,
} from '../types';
import { getDefaultDateRange, getQuickRange, QuickDatePreset } from '../utils/dateUtils';
import {
  getPrecioVigente,
  getPagoPorDulce,
  calculateReparto,
  calculateReconciliation,
  getRecetaAgotados,
  isActiveRecord,
  calculatePortionCost,
} from '../lib/calculations';
import {
  analyzeImportDataset,
  appendBackupHistorySnapshot,
  buildOfficialExportEnvelope,
  computeDatasetFingerprint,
  createBackupSnapshot,
  generateUniqueId,
  ImportAnalysisResult,
  loadBackupHistory,
  repairDatasetIntegrity,
  SAFETY_BACKUP_STORAGE_KEY,
  verifyDatasetIntegrity,
} from '../lib/dataIntegrity';
import { useAuth } from './AuthContext';
import {
  buildAllowedEmails,
  checkUserAccess,
  executePendingSyncOperation,
  fetchAllFirestoreFromServer,
  isPrimaryAdminEmail,
  reconcileAuthorizedUsersInFirestore,
  replaceAllFirestoreData,
  seedFirestoreIfNeeded,
  subscribeToFirestoreData,
  UserAccessDenyReason,
} from '../lib/firestoreStore';
import {
  applyPendingOpsOverlay,
  createPendingOperation,
  isTransientNetworkError,
  LAST_CONFIRMED_SYNC_KEY,
  loadPendingQueue,
  loadServerVersions,
  PendingSyncOperation,
  savePendingQueue,
  saveServerVersions,
  ServerDocMeta,
  SyncOperationPayload,
} from '../lib/syncQueue';

const STORAGE_KEY = 'dulceria_tatao_data_v2';
const NOTES_KEY = 'dulceria_tatao_reconciliation_note';

type AccessStatus = 'loading' | 'unauthenticated' | 'authorized' | 'denied';
type UserRole = 'Administrador' | 'Operador' | 'Lector';

interface AppContextType {
  data: AppData;
  currentModule: ModuleName;
  setCurrentModule: (mod: ModuleName) => void;
  fechaDesde: string;
  fechaHasta: string;
  setDateRange: (desde: string, hasta: string) => void;
  applyQuickPreset: (preset: QuickDatePreset) => void;
  reconciliationNote: string;
  saveReconciliationNote: (note: string) => void;

  // Estado de acceso y Firestore
  accessStatus: AccessStatus;
  accessDeniedReason: UserAccessDenyReason | 'offline_verification' | null;
  retryAccessCheck: () => void;
  currentUserRole: UserRole | null;
  isFirestoreReady: boolean;

  // Contador global de alertas pendientes, repartos pendientes y recetas con material agotado
  pendingAlertsCount: number;
  pendingRepartosCount: number;
  outOfStockRecetasCount: number;

  // Justificaciones de diferencias
  justificaciones: JustificacionDiferencia[];
  addJustificacion: (fecha: string, nota: string, producto?: string) => void;
  updateJustificacion: (id: string, nota: string) => void;
  deleteJustificacion: (id: string) => void;

  // Producción
  addProduccion: (lote: Omit<ProduccionLote, 'id' | 'costo'>) => void;
  updateProduccion: (id: string, lote: Partial<ProduccionLote>) => void;
  deleteProduccion: (id: string, motivo?: string) => void;

  // Ventas
  getNextValeNumber: () => string;
  addVenta: (venta: Omit<VentaVale, 'id' | 'vale'>) => void;
  updateVenta: (id: string, venta: Partial<VentaVale>) => void;
  deleteVenta: (id: string, motivo?: string) => void;

  // Gastos
  addGasto: (gasto: Omit<GastoItem, 'id'>) => void;
  updateGasto: (id: string, gasto: Partial<GastoItem>) => void;
  deleteGasto: (id: string, motivo?: string) => void;

  // Caja & Repartos
  marcarRepartoPagado: (repartoId: string, fechaPago: string) => void;
  deshacerRepartoPagado: (repartoId: string) => void;
  updateReglasReparto: (fondoPct: number, administradorPct: number, duenos: string[]) => void;
  updateCajaConfig: (saldoInicial: number, fechaInicio: string) => void;

  // Almacén
  addAlmacenItem: (item: Omit<AlmacenItem, 'id' | 'codigo' | 'movimientos'>) => void;
  updateAlmacenItem: (id: string, item: Partial<AlmacenItem>) => void;
  deleteAlmacenItem: (id: string) => void;
  addMovimientoAlmacen: (
    itemId: string,
    tipo: 'Entrada' | 'Salida',
    cantidad: number,
    concepto: string,
    comprobante?: string,
    fecha?: string,
    options?: { allowExcessAdjustment?: boolean; justificacion?: string }
  ) => { ok: boolean; message?: string };
  revertirMovimientoAlmacen: (itemId: string, movId: string) => void;

  // Clientes
  addCliente: (cli: Omit<Cliente, 'id'>) => void;
  updateCliente: (id: string, cli: Partial<Cliente>) => void;
  deleteCliente: (id: string) => void;

  // Productos & Precios
  addProducto: (prod: {
    nombre: string;
    precioVenta: number;
    fechaInicio: string;
    vigenteHasta?: string | null;
    activo?: boolean;
  }) => void;
  updateProductoActivo: (id: string, activo: boolean) => void;
  updatePrecioProducto: (
    id: string,
    nuevoPrecio: number,
    fechaInicio: string,
    vigenteHasta?: string | null
  ) => void;
  updateCostoUnitario: (id: string, costoUnitario: number | null) => void;
  updateParametrosProducto: (
    productoNombre: string,
    pagoTrabajador: number,
    gananciaUnidad: number,
    desde: string
  ) => void;

  // Submenú 2: Recetas
  addReceta: (rec: Omit<Receta, 'id'>) => void;
  updateReceta: (id: string, rec: Partial<Receta>) => void;
  deleteReceta: (id: string) => void;

  // Ajustes -> Usuarios
  usuariosAutorizados: UsuarioAutorizado[];
  addUsuarioAutorizado: (usr: Omit<UsuarioAutorizado, 'id' | 'fechaAgregado'>) => void;
  updateUsuarioAutorizado: (id: string, usr: Partial<UsuarioAutorizado>) => void;
  deleteUsuarioAutorizado: (id: string) => void;
  syncUsersPermissions: () => Promise<{ ok: boolean; message: string }>;

  // Historial de Accesos y Modificaciones
  historialAuditoria: HistorialAuditoriaItem[];
  logAuditoria: (
    accion: 'Acceso / Login' | 'Creación' | 'Modificación' | 'Anulación' | 'Eliminación' | 'Cambio de Rol',
    modulo: string,
    descripcion: string,
    detalles?: string
  ) => void;

  // Facturas
  getNextFacturaNumber: () => string;
  addFactura: (factura: Omit<FacturaItem, 'id'>) => { ok: boolean; message?: string };
  deleteFactura: (id: string, motivo?: string) => void;

  // Respaldos e integridad de importación
  analyzeBackup: (backupContent: string, fileName?: string) => ImportAnalysisResult;
  importBackup: (
    backupContent: string,
    options?: { confirmed?: boolean; fileName?: string; source?: string }
  ) => { ok: boolean; message: string; report?: RestorationAuditReport };
  restoreSafetyBackup: () => { ok: boolean; message: string; report?: RestorationAuditReport };
  getLatestSafetyBackup: () => PuntoRestauracionSnapshot | null;
  backupHistory: PuntoRestauracionSnapshot[];
  createManualSnapshot: () => PuntoRestauracionSnapshot | null;
  restoreSnapshotById: (snapshotId: string) => { ok: boolean; message: string; report?: RestorationAuditReport };
  exportBackup: () => void;

  // Sincronización en la Nube, Cola Persistente y Recuperación
  isSyncing: boolean;
  isOnline: boolean;
  lastCloudSync: Date | null;
  pendingSyncOps: PendingSyncOperation[];
  syncStatusMessage: { type: 'success' | 'error' | 'info'; text: string } | null;
  setSyncStatusMessage: (msg: { type: 'success' | 'error' | 'info'; text: string } | null) => void;
  autoSyncWarning: { active: boolean; secondsLeft: number } | null;
  isAutoSyncEnabled: boolean;
  setIsAutoSyncEnabled: (enabled: boolean) => void;
  isCloudSyncModalOpen: boolean;
  setIsCloudSyncModalOpen: (open: boolean) => void;
  syncWithCloud: (mode?: 'pull' | 'push') => Promise<{ success: boolean; message: string }>;
  retryPendingSync: () => Promise<{ synced: number; conflicts: number; failed: number }>;
  resolveSyncConflict: (opId: string, resolution: 'keep_remote' | 'force_local') => Promise<void>;
  discardPendingOperation: (opId: string) => Promise<void>;
  postponeAutoSync: (minutes?: number) => void;
  dismissAutoSyncWarning: () => void;
  triggerManualAutoSyncTest: () => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// Normalization helper
function normalizeData(raw: Partial<AppData> | null | undefined): AppData {
  const init = initialJson as unknown as AppData;
  if (!raw || typeof raw !== 'object') {
    return normalizeData(init);
  }

  const rawClients = Array.isArray(raw.clientes) ? raw.clientes : init.clientes || [];
  const rawVentas = Array.isArray(raw.ventas) ? raw.ventas : init.ventas || [];

  const normalizeClientName = (name: string) => {
    if (name === 'Mostrador / Público general') return 'Otros';
    if (name === 'Nuevo') return 'Deisy';
    return name;
  };

  const normClients = [...rawClients]
    .map((c) => ({
      ...c,
      nombre: normalizeClientName(c.nombre),
    }))
    .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' }));

  const normVentas = [...rawVentas]
    .map((v) => ({
      ...v,
      cliente: normalizeClientName(v.cliente),
      formaPago: v.formaPago || 'Efectivo',
    }))
    .sort((a, b) => {
      const fCmp = (b.fecha || '').localeCompare(a.fecha || '');
      if (fCmp !== 0) return fCmp;
      return (parseInt(b.vale, 10) || 0) - (parseInt(a.vale, 10) || 0);
    });

  const normFacturas: FacturaItem[] = (Array.isArray(raw.facturas) ? raw.facturas : [])
    .filter((f) => !f.id?.startsWith('fac-vale-'))
    .map((f) => ({
      ...f,
      cliente: normalizeClientName(f.cliente),
    }))
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.numero || '').localeCompare(a.numero || ''));

  const normProduccion = [...(Array.isArray(raw.produccion) ? raw.produccion : init.produccion || [])].sort(
    (a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.id || '').localeCompare(a.id || '')
  );

  const normGastos = [...(Array.isArray(raw.gastos) ? raw.gastos : init.gastos || [])].sort(
    (a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.id || '').localeCompare(a.id || '')
  );

  const normRepartos = [...(Array.isArray(raw.repartos) ? raw.repartos : init.repartos || [])].sort((a, b) =>
    (a.desde || '').localeCompare(b.desde || '')
  );

  const normRecetas = [...(Array.isArray(raw.recetas) ? raw.recetas : [])].sort((a, b) =>
    (b.fechaCreacion || '').localeCompare(a.fechaCreacion || '') ||
    (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' })
  );

  // Migrate Almacen to include price
  const normAlmacen: AlmacenItem[] = [...(Array.isArray(raw.almacen) ? raw.almacen : init.almacen || [])]
    .map((a) => ({
      ...a,
      precio: a.precio || 0,
    }))
    .sort((a, b) => (a.codigo || '').localeCompare(b.codigo || ''));

  const defaultUsuarios: UsuarioAutorizado[] = [
    {
      id: 'usr-admin-yanosky',
      email: 'acostacastilleroyanosky@gmail.com',
      nombre: 'Yanosky Acosta (Admin)',
      rol: 'Administrador',
      fechaAgregado: '2026-11-10',
      activo: true,
    },
  ];

  const normUsuarios: UsuarioAutorizado[] =
    Array.isArray(raw.usuariosAutorizados) && raw.usuariosAutorizados.length > 0
      ? raw.usuariosAutorizados
      : defaultUsuarios;

  const rawProductos = Array.isArray(raw.productos) ? raw.productos : init.productos || [];
  const normProductos: Producto[] = [...rawProductos]
    .map((p) => ({
      ...p,
      activo: p.activo !== false,
    }))
    .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' }));

  const normJustificaciones = [...(Array.isArray(raw.justificaciones) ? raw.justificaciones : [])].sort((a, b) =>
    (b.fechaRegistro || '').localeCompare(a.fechaRegistro || '')
  );

  const normHistorialAuditoria = [...(Array.isArray(raw.historialAuditoria) ? raw.historialAuditoria : [])].sort((a, b) =>
    (b.fecha || '').localeCompare(a.fecha || '')
  );

  const normalizedBase: AppData = {
    meta: raw.meta || init.meta,
    repartos: normRepartos,
    clientes: normClients,
    productos: normProductos,
    produccion: normProduccion,
    ventas: normVentas,
    gastos: normGastos,
    almacen: normAlmacen,
    facturas: normFacturas,
    caja: raw.caja || init.caja,
    justificaciones: normJustificaciones,
    recetas: normRecetas,
    usuariosAutorizados: normUsuarios,
    historialAuditoria: normHistorialAuditoria,
  };

  return repairDatasetIntegrity(normalizedBase).data;
}

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, loading: authLoading } = useAuth();

  const [accessStatus, setAccessStatus] = useState<AccessStatus>('loading');
  const [accessDeniedReason, setAccessDeniedReason] = useState<
    UserAccessDenyReason | 'offline_verification' | null
  >(null);
  const [accessCheckNonce, setAccessCheckNonce] = useState<number>(0);
  const [currentUserRole, setCurrentUserRole] = useState<UserRole | null>(null);
  const [isFirestoreReady, setIsFirestoreReady] = useState<boolean>(false);
  const [hasServerRecetas, setHasServerRecetas] = useState<boolean>(false);
  const [hasServerAlmacen, setHasServerAlmacen] = useState<boolean>(false);
  const [hasServerUsuarios, setHasServerUsuarios] = useState<boolean>(false);
  const hasAutoReconciledUsersRef = useRef<boolean>(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const retryAccessCheck = () => {
    setAccessDeniedReason(null);
    setAccessCheckNonce((n) => n + 1);
  };

  if (fatalError) {
    throw fatalError;
  }

  // Cloud Sync & Persistent Queue State
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine !== false : true
  );
  const [lastCloudSync, setLastCloudSync] = useState<Date | null>(() => {
    try {
      const s = localStorage.getItem(LAST_CONFIRMED_SYNC_KEY);
      return s ? new Date(s) : null;
    } catch {
      return null;
    }
  });
  const [pendingSyncOps, setPendingSyncOps] = useState<PendingSyncOperation[]>(() => loadPendingQueue());
  const pendingQueueRef = useRef<PendingSyncOperation[]>(pendingSyncOps);
  const serverVersionsRef = useRef<Record<string, ServerDocMeta>>(loadServerVersions());
  const isFlushingQueueRef = useRef<boolean>(false);

  const updatePendingQueue = (next: PendingSyncOperation[]) => {
    pendingQueueRef.current = next;
    setPendingSyncOps(next);
    const res = savePendingQueue(next);
    if (!res.ok) {
      console.error('Critical sync queue persistence failure:', res.error);
      showToast(
        'error',
        'Error crítico: No se pudo guardar la cola de operaciones pendientes de forma segura. Comprueba el almacenamiento local o permisos del navegador.',
        10000
      );
    }
  };

  const mergeServerVersions = (docMetas: Record<string, ServerDocMeta>) => {
    if (!docMetas || Object.keys(docMetas).length === 0) return;
    const merged = { ...serverVersionsRef.current, ...docMetas };
    serverVersionsRef.current = merged;
    saveServerVersions(merged);
  };

  const recordConfirmedCloudSync = (date = new Date()) => {
    setLastCloudSync(date);
    try {
      localStorage.setItem(LAST_CONFIRMED_SYNC_KEY, date.toISOString());
    } catch {}
  };

  const [syncStatusMessage, setSyncStatusMessage] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [autoSyncWarning, setAutoSyncWarning] = useState<{
    active: boolean;
    secondsLeft: number;
  } | null>(null);
  const [isAutoSyncEnabled, setIsAutoSyncEnabledState] = useState<boolean>(true);
  const [isCloudSyncModalOpen, setIsCloudSyncModalOpen] = useState<boolean>(false);

  const setIsAutoSyncEnabled = (enabled: boolean) => {
    setIsAutoSyncEnabledState(enabled);
  };

  // Initial local cache load for instant paint
  const [data, setData] = useState<AppData>(() => {
    let result: AppData;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        result = normalizeData(parsed);
      } else {
        result = normalizeData(initialJson as unknown as AppData);
      }
    } catch (e) {
      console.error('Error loading data from localStorage', e);
      result = normalizeData(initialJson as unknown as AppData);
    }

    try {
      const savedJust = localStorage.getItem('dulceria_tatao_justificaciones');
      if (savedJust) {
        const parsedJust = JSON.parse(savedJust);
        if (Array.isArray(parsedJust) && parsedJust.length > 0 && (!result.justificaciones || result.justificaciones.length === 0)) {
          result.justificaciones = parsedJust;
        }
      }
    } catch {}

    return result;
  });

  const dataRef = useRef<AppData>(data);
  dataRef.current = data;

  const [backupHistory, setBackupHistory] = useState<PuntoRestauracionSnapshot[]>(() =>
    loadBackupHistory()
  );
  const backupHistoryRef = useRef<PuntoRestauracionSnapshot[]>(backupHistory);
  backupHistoryRef.current = backupHistory;

  const recordBackupSnapshot = (
    targetData: AppData,
    motivo: string,
    source = 'Respaldo Local Dulcería TATAO'
  ): PuntoRestauracionSnapshot | null => {
    try {
      const snap = createBackupSnapshot(targetData, motivo, STORAGE_KEY, source);
      const updated = appendBackupHistorySnapshot(snap, 5);
      backupHistoryRef.current = updated;
      setBackupHistory(updated);
      return snap;
    } catch {
      return null;
    }
  };

  const showToast = (type: 'success' | 'error' | 'info', text: string, ms = 4500) => {
    setSyncStatusMessage({ type, text });
    window.setTimeout(() => setSyncStatusMessage(null), ms);
  };

  // Deterministic official seed source when Firestore is initially empty:
  // Always uses the verified official baseline (src/data/datos_tatao.json).
  // Never promote browser localStorage automatically over the official baseline by record count.
  const gatherOfficialInitialDataset = async (): Promise<AppData> => {
    return normalizeData(initialJson as unknown as AppData);
  };

  // Save data mirror to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error('Error saving data to localStorage', e);
    }
  }, [data]);

  // Automatic periodic local backup snapshot when dataset fingerprint changes
  useEffect(() => {
    if (accessStatus !== 'authorized') return;

    const maybeCreateAutoSnapshot = () => {
      const current = dataRef.current;
      const hash = computeDatasetFingerprint(current);
      const latest = backupHistoryRef.current[0];
      if (!latest || latest.hashDatos !== hash) {
        recordBackupSnapshot(
          current,
          'Respaldo automático periódico',
          isFirestoreReady ? 'Auto-Respaldo (Firestore sincronizado)' : 'Auto-Respaldo (Caché local)'
        );
      }
    };

    const bootTimer = window.setTimeout(maybeCreateAutoSnapshot, 4000);
    const intervalId = window.setInterval(maybeCreateAutoSnapshot, 5 * 60 * 1000);
    return () => {
      window.clearTimeout(bootTimer);
      window.clearInterval(intervalId);
    };
  }, [accessStatus, isFirestoreReady]);

  // Firestore Auth Gate + Seed + Real-Time Listener
  useEffect(() => {
    if (authLoading) {
      setAccessStatus('loading');
      setAccessDeniedReason(null);
      return;
    }

    if (!user || !user.email) {
      setAccessStatus('unauthenticated');
      setAccessDeniedReason(null);
      setCurrentUserRole(null);
      setIsFirestoreReady(false);
      setHasServerRecetas(false);
      setHasServerAlmacen(false);
      setHasServerUsuarios(false);
      hasAutoReconciledUsersRef.current = false;
      return;
    }

    let isMounted = true;
    let unsubscribe: (() => void) | null = null;
    let retryTimer: number | null = null;
    let offlineVerificationPending = false;
    const userEmail = user.email.trim().toLowerCase();
    const isEmailVerified = user.emailVerified !== false;
    const isAdminUser = isPrimaryAdminEmail(userEmail);

    const isOfflineOrNetworkError = (err: unknown): boolean => {
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      return (
        msg.includes('client is offline') ||
        msg.includes('unavailable') ||
        msg.includes('could not reach') ||
        msg.includes('network') ||
        msg.includes('timeout')
      );
    };

    const attachRealtimeListeners = () => {
      if (unsubscribe || !isMounted) return;
      unsubscribe = subscribeToFirestoreData(
        userEmail,
        isAdminUser,
        (patch, syncMeta) => {
          if (!isMounted) return;
          mergeServerVersions(syncMeta.docMetas);

          setData((prev) => {
            const merged = normalizeData({ ...prev, ...patch });
            // Preserve unsynced local operations so incoming snapshots never silently overwrite them
            const withPending = applyPendingOpsOverlay(merged, pendingQueueRef.current);
            dataRef.current = withPending;
            return withPending;
          });

          if (!syncMeta.fromCache) {
            if (Object.prototype.hasOwnProperty.call(patch, 'recetas')) {
              setHasServerRecetas(true);
            }
            if (Object.prototype.hasOwnProperty.call(patch, 'almacen')) {
              setHasServerAlmacen(true);
            }
            if (Object.prototype.hasOwnProperty.call(patch, 'usuariosAutorizados')) {
              setHasServerUsuarios(true);
            }
            setIsFirestoreReady(true);
            if (!syncMeta.hasPendingWrites && pendingQueueRef.current.length === 0) {
              recordConfirmedCloudSync(new Date());
            }
          }
        },
        (err, path) => {
          if (!isMounted) return;
          const msg = err.message.toLowerCase();
          if (msg.includes('permission')) {
            showToast(
              'error',
              `Permisos pendientes o insuficientes al leer "${path}" en Firestore. Un Administrador debe sincronizar los permisos en Usuarios.`,
              7000
            );
          } else {
            setFatalError(err);
          }
        }
      );
    };

    async function initFirestoreSession() {
      let accessConfirmed = false;
      setAccessStatus('loading');
      setAccessDeniedReason(null);
      setIsSyncing(true);
      try {
        const access = await checkUserAccess(userEmail, isEmailVerified);
        if (!isMounted) return;

        if (!access.authorized || !access.rol) {
          setAccessDeniedReason(access.reason || 'not_registered');
          setAccessStatus('denied');
          setCurrentUserRole(null);
          setIsFirestoreReady(false);
          setIsSyncing(false);
          return;
        }

        accessConfirmed = true;
        setCurrentUserRole(access.rol);
        setAccessDeniedReason(null);
        setAccessStatus('authorized');
        logAuditoria('Acceso / Login', 'Sistema', 'Inicio de sesión exitoso en la aplicación', `Rol: ${access.rol}`);

        if (isAdminUser) {
          const seedResult = await seedFirestoreIfNeeded(gatherOfficialInitialDataset, userEmail);
          if (seedResult.offline && isMounted) {
            setIsFirestoreReady(false);
            showToast(
              'info',
              'Firestore sin respuesta (modo local activo). Las operaciones se guardan en cola persistente para sincronizarse al reconectar.',
              7000
            );
            if (retryTimer === null) {
              retryTimer = window.setTimeout(() => {
                retryTimer = null;
                if (isMounted && isAdminUser) {
                  seedFirestoreIfNeeded(gatherOfficialInitialDataset, userEmail)
                    .then((res) => {
                      if (res.seeded && isMounted) {
                        showToast('success', 'Base de datos sincronizada con Firebase Firestore.');
                      }
                    })
                    .catch(() => {});
                }
              }, 8000);
            }
          } else if (seedResult.seeded && isMounted) {
            showToast('success', 'Base de datos migrada y sincronizada en Firebase Firestore.');
          }
        }

        if (!isMounted) return;
        attachRealtimeListeners();

        // Recover any operations left pending from a previous interrupted session
        if (pendingQueueRef.current.length > 0) {
          flushSyncQueueInternal().catch(() => {});
        }
      } catch (err) {
        if (!isMounted) return;

        if (isOfflineOrNetworkError(err)) {
          console.warn('Firestore session temporarily offline during init:', err);
          setIsFirestoreReady(false);
          if (!accessConfirmed) {
            offlineVerificationPending = true;
            setAccessDeniedReason('offline_verification');
            setAccessStatus('denied');
          } else {
            showToast(
              'error',
              'Sin respuesta de Firestore (modo local activo). Las operaciones quedan en cola pendiente.',
              7000
            );
            attachRealtimeListeners();
            if (retryTimer === null) {
              retryTimer = window.setTimeout(() => {
                retryTimer = null;
                if (isMounted && isAdminUser) {
                  seedFirestoreIfNeeded(gatherOfficialInitialDataset, userEmail)
                    .then((res) => {
                      if (res.seeded && isMounted) {
                        showToast('success', 'Base de datos sincronizada con Firebase Firestore.');
                      }
                    })
                    .catch(() => {});
                }
              }, 8000);
            }
          }
        } else {
          console.error('Error initializing Firestore session:', err);
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      } finally {
        if (isMounted) setIsSyncing(false);
      }
    }

    initFirestoreSession();

    const handleOnline = () => {
      setIsOnline(true);
      if (!isMounted) return;
      if (offlineVerificationPending) {
        offlineVerificationPending = false;
        setAccessCheckNonce((prev) => prev + 1);
        return;
      }
      if (isAdminUser) {
        seedFirestoreIfNeeded(gatherOfficialInitialDataset, userEmail)
          .then((res) => {
            if (res.seeded && isMounted) {
              showToast('success', 'Conexión restaurada: datos sincronizados con Firestore.');
            }
          })
          .catch(() => {});
      }
      if (pendingQueueRef.current.length > 0) {
        flushSyncQueueInternal().catch(() => {});
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
      setIsFirestoreReady(false);
      showToast('info', 'Conexión perdida. Los cambios se guardarán localmente en cola pendiente.', 5000);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const queueRetryInterval = window.setInterval(() => {
      if (!isMounted) return;
      const hasRetryable = pendingQueueRef.current.some(
        (op) => op.status === 'pending' || op.status === 'failed'
      );
      if (hasRetryable && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        flushSyncQueueInternal().catch(() => {});
      }
    }, 15000);

    return () => {
      isMounted = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(queueRetryInterval);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (unsubscribe) unsubscribe();
    };
  }, [authLoading, user, accessCheckNonce]);

  // Persistent Queue Processor with Conflict Detection & Recovery
  async function flushSyncQueueInternal(
    forceOpIds?: Set<string>
  ): Promise<{ synced: number; conflicts: number; failed: number }> {
    if (!user?.email) return { synced: 0, conflicts: 0, failed: 0 };
    if (isFlushingQueueRef.current) return { synced: 0, conflicts: 0, failed: 0 };

    const initialQueue = pendingQueueRef.current;
    if (initialQueue.length === 0) return { synced: 0, conflicts: 0, failed: 0 };

    isFlushingQueueRef.current = true;
    setIsSyncing(true);
    let synced = 0;
    let conflicts = 0;
    let failed = 0;

    try {
      let currentQueue = [...pendingQueueRef.current];
      const allowed = getAllowedEmails();

      for (const candidate of initialQueue) {
        // Conflicts wait for explicit user decision unless forced by resolveSyncConflict
        if (candidate.status === 'conflict' && !forceOpIds?.has(candidate.id)) {
          conflicts++;
          continue;
        }

        const nowIso = new Date().toISOString();
        currentQueue = currentQueue.map((item) =>
          item.id === candidate.id ? { ...item, status: 'syncing', updatedAt: nowIso } : item
        );
        updatePendingQueue(currentQueue);

        try {
          const res = await executePendingSyncOperation(
            candidate,
            allowed,
            Boolean(forceOpIds?.has(candidate.id))
          );

          if (res.ok) {
            mergeServerVersions(res.updatedMetas);
            currentQueue = pendingQueueRef.current.filter((item) => item.id !== candidate.id);
            updatePendingQueue(currentQueue);
            synced++;
            setIsFirestoreReady(true);
          } else {
            conflicts++;
            currentQueue = pendingQueueRef.current.map((item) =>
              item.id === candidate.id
                ? {
                    ...item,
                    status: 'conflict',
                    updatedAt: new Date().toISOString(),
                    attempts: item.attempts + 1,
                    lastAttemptAt: new Date().toISOString(),
                    lastError: res.conflict.reason,
                    conflictInfo: res.conflict,
                  }
                : item
            );
            updatePendingQueue(currentQueue);
            logAuditoria(
              'Modificación',
              'Sincronización',
              `Conflicto detectado en "${candidate.label}"`,
              res.conflict.reason
            );
            showToast(
              'error',
              `Conflicto detectado en "${candidate.label}": otro equipo modificó el registro. Abre Firestore para resolverlo.`,
              7000
            );
          }
        } catch (err) {
          failed++;
          const transient = isTransientNetworkError(err);
          if (transient) setIsFirestoreReady(false);
          const errMsg = transient
            ? 'Sin conexión con Firestore. En espera de reintento automático.'
            : err instanceof Error
            ? err.message
            : 'Error sincronizando operación';

          currentQueue = pendingQueueRef.current.map((item) =>
            item.id === candidate.id
              ? {
                  ...item,
                  status: 'failed',
                  updatedAt: new Date().toISOString(),
                  attempts: item.attempts + 1,
                  lastAttemptAt: new Date().toISOString(),
                  lastError: errMsg,
                }
              : item
          );
          updatePendingQueue(currentQueue);

          if (!transient) {
            console.error('Persistent queue operation failed:', err);
            if (candidate.payload.kind === 'usuario_sync') {
              showToast(
                'error',
                `No se pudo guardar en Firestore el acceso de ${candidate.payload.usuario.email}: ${errMsg}`,
                7000
              );
            }
          }
          // Stop FIFO flush if offline so later dependent operations wait
          if (transient) break;
        }
      }

      if (pendingQueueRef.current.length === 0 && synced > 0) {
        recordConfirmedCloudSync(new Date());
      }
    } finally {
      isFlushingQueueRef.current = false;
      setIsSyncing(false);
    }

    return { synced, conflicts, failed };
  }

  const retryPendingSync = async () => {
    const result = await flushSyncQueueInternal();
    if (result.synced > 0 && pendingQueueRef.current.length === 0) {
      showToast('success', `Cola sincronizada: ${result.synced} operación(es) confirmada(s) en Firestore.`);
    } else if (result.conflicts > 0) {
      showToast('error', `Hay ${result.conflicts} conflicto(s) entre equipos que requieren tu decisión.`, 6000);
    } else if (result.failed > 0) {
      showToast('info', 'Firestore sigue sin respuesta. Las operaciones permanecen seguras en la cola local.', 5000);
    }
    return result;
  };

  const resolveSyncConflict = async (opId: string, resolution: 'keep_remote' | 'force_local') => {
    const target = pendingQueueRef.current.find((op) => op.id === opId);
    if (!target) return;

    if (resolution === 'keep_remote') {
      const remaining = pendingQueueRef.current.filter((op) => op.id !== opId);
      updatePendingQueue(remaining);
      if (user?.email) {
        const userEmail = user.email.trim().toLowerCase();
        setIsSyncing(true);
        try {
          const fetched = await fetchAllFirestoreFromServer(
            userEmail,
            isPrimaryAdminEmail(userEmail),
            mergeServerVersions
          );
          const merged = normalizeData({ ...dataRef.current, ...fetched });
          const withRemaining = applyPendingOpsOverlay(merged, remaining);
          setData(withRemaining);
          dataRef.current = withRemaining;
          if (remaining.length === 0) {
            recordConfirmedCloudSync(new Date());
          }
          logAuditoria(
            'Modificación',
            'Sincronización',
            `Conflicto resuelto conservando servidor: "${target.label}"`,
            target.conflictInfo?.path
          );
          showToast('success', 'Se conservó la versión del servidor y se descartó el cambio local en conflicto.');
        } catch (err) {
          showToast('error', 'No se pudo recargar la versión remota desde Firestore.');
        } finally {
          setIsSyncing(false);
        }
      }
      return;
    }

    // force_local: bypass conflict check for this specific operation ID after explicit user choice
    const resetQueue = pendingQueueRef.current.map((op) =>
      op.id === opId ? { ...op, status: 'pending' as const, conflictInfo: undefined, lastError: undefined } : op
    );
    updatePendingQueue(resetQueue);
    const res = await flushSyncQueueInternal(new Set([opId]));
    if (res.synced > 0) {
      logAuditoria(
        'Modificación',
        'Sincronización',
        `Conflicto resuelto aplicando versión local: "${target.label}"`,
        target.conflictInfo?.path
      );
      showToast('success', 'Cambio local aplicado en Firestore tras confirmación explícita.');
    }
  };

  const discardPendingOperation = async (opId: string) => {
    const remaining = pendingQueueRef.current.filter((op) => op.id !== opId);
    updatePendingQueue(remaining);
    if (user?.email) {
      const userEmail = user.email.trim().toLowerCase();
      try {
        const fetched = await fetchAllFirestoreFromServer(
          userEmail,
          isPrimaryAdminEmail(userEmail),
          mergeServerVersions
        );
        const merged = normalizeData({ ...dataRef.current, ...fetched });
        const withRemaining = applyPendingOpsOverlay(merged, remaining);
        setData(withRemaining);
        dataRef.current = withRemaining;
        if (remaining.length === 0) recordConfirmedCloudSync(new Date());
      } catch {}
    }
    showToast('info', 'Operación descartada de la cola pendiente.');
  };

  // Manual Sync with Firestore (pull fresh from server or push current local dataset)
  const syncWithCloud = async (
    mode: 'pull' | 'push' = 'pull'
  ): Promise<{ success: boolean; message: string }> => {
    if (!user?.email) {
      return { success: false, message: 'Debes iniciar sesión con Google para sincronizar.' };
    }
    const userEmail = user.email.trim().toLowerCase();
    setIsSyncing(true);
    try {
      if (mode === 'push') {
        if (currentUserRole && currentUserRole !== 'Administrador') {
          const deniedMsg = 'Solo el rol Administrador puede sobrescribir la base completa en Firestore.';
          showToast('error', deniedMsg, 5000);
          return { success: false, message: deniedMsg };
        }
        await replaceAllFirestoreData(dataRef.current, userEmail);
        updatePendingQueue([]);
        const syncDate = new Date();
        recordConfirmedCloudSync(syncDate);
        setIsFirestoreReady(true);
        const msg = `Datos confirmados en Firebase Firestore a las ${syncDate.toLocaleTimeString('es-CU')}.`;
        showToast('success', msg, 5000);
        return { success: true, message: msg };
      } else {
        if (pendingQueueRef.current.length > 0) {
          const flushRes = await flushSyncQueueInternal();
          if (pendingQueueRef.current.length > 0) {
            const msg = `Hay ${pendingQueueRef.current.length} operación(es) local(es) pendiente(s) o en conflicto; no se sobrescribirán silenciosamente.`;
            showToast('error', msg, 6000);
            return { success: false, message: msg };
          }
          if (flushRes.synced > 0) {
            showToast('info', `Se confirmaron ${flushRes.synced} operación(es) antes de actualizar.`);
          }
        }
        const fetched = await fetchAllFirestoreFromServer(
          userEmail,
          isPrimaryAdminEmail(userEmail),
          mergeServerVersions
        );
        const normalized = normalizeData({ ...dataRef.current, ...fetched });
        setData(normalized);
        dataRef.current = normalized;
        const syncDate = new Date();
        recordConfirmedCloudSync(syncDate);
        setIsFirestoreReady(true);
        const vCount = normalized.ventas?.length || 0;
        const pCount = normalized.produccion?.length || 0;
        const gCount = normalized.gastos?.length || 0;
        const msg = `Sincronización confirmada en Firestore: ${vCount} ventas, ${pCount} lotes y ${gCount} gastos.`;
        showToast('success', msg, 5000);
        return { success: true, message: msg };
      }
    } catch (err: any) {
      if (isTransientNetworkError(err)) setIsFirestoreReady(false);
      const errorMsg = `Error al sincronizar con Firestore: ${err?.message || 'Error de conexión'}`;
      showToast('error', errorMsg, 6000);
      return { success: false, message: errorMsg };
    } finally {
      setIsSyncing(false);
    }
  };

  const postponeAutoSync = () => {
    setAutoSyncWarning(null);
  };

  const dismissAutoSyncWarning = () => {
    setAutoSyncWarning(null);
  };

  const triggerManualAutoSyncTest = () => {
    syncWithCloud('pull');
  };

  // Reconciliation note
  const [reconciliationNote, setReconciliationNote] = useState<string>(() => {
    try {
      return localStorage.getItem(NOTES_KEY) || '';
    } catch {
      return '';
    }
  });

  const saveReconciliationNote = (note: string) => {
    setReconciliationNote(note);
    try {
      localStorage.setItem(NOTES_KEY, note);
    } catch (e) {
      console.error('Error saving note', e);
    }
  };

  // Global Navigation: starts on 'Panel'
  const [currentModule, setCurrentModule] = useState<ModuleName>('Panel');

  // Global Date State
  const defaultRange = useMemo(() => getDefaultDateRange(), []);
  const [fechaDesde, setFechaDesde] = useState<string>(defaultRange.desde);
  const [fechaHasta, setFechaHasta] = useState<string>(defaultRange.hasta);

  const setDateRange = (desde: string, hasta: string) => {
    setFechaDesde(desde);
    setFechaHasta(hasta);
  };

  const applyQuickPreset = (preset: QuickDatePreset) => {
    const range = getQuickRange(preset, data.caja.fechaInicio || '2026-09-21');
    setDateRange(range.desde, range.hasta);
  };

  const getAllowedEmails = () => buildAllowedEmails(dataRef.current.usuariosAutorizados || []);

  const enqueueSyncOp = (params: {
    label: string;
    targetPaths: string[];
    checkConflictPaths?: string[];
    payload: SyncOperationPayload;
  }) => {
    const actorEmail = user?.email?.trim().toLowerCase() || 'local';
    const op = createPendingOperation({
      actorEmail,
      label: params.label,
      targetPaths: params.targetPaths,
      checkConflictPaths: params.checkConflictPaths,
      serverVersions: serverVersionsRef.current,
      allowedEmails: getAllowedEmails(),
      payload: params.payload,
    });
    const nextQueue = [...pendingQueueRef.current, op];
    updatePendingQueue(nextQueue);

    if (!user?.email) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast('info', `Guardado localmente ("${params.label}"). Pendiente de sincronizar con Firestore.`, 4500);
      return;
    }

    flushSyncQueueInternal().catch(() => {});
  };

  const getActorEmail = () => user?.email?.trim().toLowerCase() || 'local';

  const buildDiffDetails = (
    changes: Array<[string, string | number | boolean | null | undefined, string | number | boolean | null | undefined]>
  ): string => {
    const diffs: string[] = [];
    for (const [label, before, after] of changes) {
      const bStr = before === undefined || before === null || before === '' ? '—' : String(before);
      const aStr = after === undefined || after === null || after === '' ? '—' : String(after);
      if (bStr !== aStr) {
        diffs.push(`${label}: ${bStr} -> ${aStr}`);
      }
    }
    return diffs.join(' | ');
  };

  const logAuditoria = (
    accion: 'Acceso / Login' | 'Creación' | 'Modificación' | 'Anulación' | 'Eliminación' | 'Cambio de Rol',
    modulo: string,
    descripcion: string,
    detalles?: string
  ) => {
    const email = getActorEmail();
    const currentUsr = dataRef.current.usuariosAutorizados?.find((u) => u.email.toLowerCase() === email.toLowerCase());
    const nombreUsuario = currentUsr?.nombre || email.split('@')[0];
    const rol = currentUserRole || currentUsr?.rol || 'Operador';

    const newItem: HistorialAuditoriaItem = {
      id: generateUniqueId('audit'),
      fecha: new Date().toISOString(),
      usuarioEmail: email,
      nombreUsuario,
      rol,
      accion,
      modulo,
      descripcion,
      detalles,
    };

    setData((prev) => ({
      ...prev,
      historialAuditoria: [newItem, ...(prev.historialAuditoria || [])].slice(0, 1000),
    }));
  };

  // ----------------------------------------------------
  // PRODUCCIÓN
  // ----------------------------------------------------
  const addProduccion = (lote: Omit<ProduccionLote, 'id' | 'costo'>) => {
    const current = dataRef.current;
    const prodObj = current.productos.find((p) => p.nombre === lote.producto);
    const precioVigente = prodObj ? getPrecioVigente(prodObj, lote.fecha) : 0;
    const costo = lote.cantidad * precioVigente;
    const newLoteId = generateUniqueId('lote');
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();

    const newLote: ProduccionLote = {
      ...lote,
      id: newLoteId,
      costo,
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Producción',
      formaPago: 'No aplica',
      referenciaDocumental: `Lote ${lote.fecha}`,
      estadoRegistro: 'Activo',
      origenTipo: 'Manual',
      origenId: newLoteId,
    };

    const pagoUnit = getPagoPorDulce(lote.producto, current.meta);
    const importeSalario = lote.cantidad * pagoUnit;

    const newSalaryGasto: GastoItem = {
      id: `gst-prod-${newLoteId}`,
      fecha: lote.fecha,
      categoria: 'Salarios',
      concepto: `Salario ${lote.producto}`,
      importe: importeSalario,
      formaPago: 'Efectivo',
      tipoSalario: 'Trabajadores',
      loteId: newLoteId,
      generadoPor: 'Producción',
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Salario Producción',
      referenciaDocumental: `Lote ${lote.fecha} (${lote.producto})`,
      estadoRegistro: 'Activo',
      origenTipo: 'Producción',
      origenId: newLoteId,
    };

    setData((prev) => ({
      ...prev,
      produccion: [newLote, ...prev.produccion],
      gastos: [newSalaryGasto, ...prev.gastos],
    }));

    enqueueSyncOp({
      label: `Nuevo lote ${newLote.producto} (${newLote.fecha})`,
      targetPaths: [`produccion/${newLote.id}`, `gastos/${newSalaryGasto.id}`],
      payload: { kind: 'produccion_save', lote: newLote, gasto: newSalaryGasto, isUpdate: false },
    });

    logAuditoria(
      'Creación',
      'Producción',
      `Nuevo lote: ${newLote.producto} (${newLote.fecha}) - Cantidad: ${newLote.cantidad}`,
      `ID: ${newLote.id}, Salario generado: ${importeSalario}`
    );
  };

  const updateProduccion = (id: string, lote: Partial<ProduccionLote>) => {
    const current = dataRef.current;
    const target = current.produccion.find((p) => p.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;

    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const merged: ProduccionLote = {
      ...target,
      ...lote,
      tipoOperacion: target.tipoOperacion || 'Producción',
      formaPago: target.formaPago || 'No aplica',
      estadoRegistro: target.estadoRegistro || 'Activo',
      origenTipo: target.origenTipo || 'Manual',
      origenId: target.origenId || target.id,
      referenciaDocumental: target.referenciaDocumental || `Lote ${lote.fecha || target.fecha}`,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };
    const prodObj = current.productos.find((prod) => prod.nombre === merged.producto);
    const precioVigente = prodObj ? getPrecioVigente(prodObj, merged.fecha) : 0;
    merged.costo = merged.cantidad * precioVigente;

    const linkedGasto = current.gastos.find((g) => g.loteId === id);
    const pagoUnit = getPagoPorDulce(merged.producto, current.meta);
    const updatedGasto: GastoItem | null = linkedGasto
      ? {
          ...linkedGasto,
          fecha: merged.fecha,
          concepto: `Salario ${merged.producto}`,
          importe: merged.cantidad * pagoUnit,
          tipoOperacion: linkedGasto.tipoOperacion || 'Salario Producción',
          estadoRegistro: linkedGasto.estadoRegistro || 'Activo',
          origenTipo: 'Producción',
          origenId: merged.id,
          referenciaDocumental: `Lote ${merged.fecha} (${merged.producto})`,
          modificadoPor: actor,
          fechaModificacion: nowIso,
        }
      : null;

    setData((prev) => ({
      ...prev,
      produccion: prev.produccion.map((p) => (p.id === id ? merged : p)),
      gastos: updatedGasto
        ? prev.gastos.map((g) => (g.id === updatedGasto.id ? updatedGasto : g))
        : prev.gastos,
    }));

    const targetPaths = updatedGasto
      ? [`produccion/${merged.id}`, `gastos/${updatedGasto.id}`]
      : [`produccion/${merged.id}`];

    enqueueSyncOp({
      label: `Editar lote ${merged.producto} (${merged.fecha})`,
      targetPaths,
      checkConflictPaths: targetPaths,
      payload: { kind: 'produccion_save', lote: merged, gasto: updatedGasto, isUpdate: true },
    });

    const diffStr = buildDiffDetails([
      ['Fecha', target.fecha, merged.fecha],
      ['Producto', target.producto, merged.producto],
      ['Cantidad', target.cantidad, merged.cantidad],
      ['Merma', target.merma || 0, merged.merma || 0],
      ['Valor', target.costo, merged.costo],
    ]);

    logAuditoria(
      'Modificación',
      'Producción',
      `Lote ${merged.producto} (${merged.fecha}) modificado`,
      `ID: ${merged.id}${diffStr ? ` | ${diffStr}` : ''}`
    );
  };

  const deleteProduccion = (id: string, motivo?: string) => {
    const target = dataRef.current.produccion.find((p) => p.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;

    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const reason = (motivo || '').trim() || 'Anulación manual de lote de producción';

    const annulledLote: ProduccionLote = {
      ...target,
      tipoOperacion: target.tipoOperacion || 'Producción',
      formaPago: target.formaPago || 'No aplica',
      referenciaDocumental: target.referenciaDocumental || `Lote ${target.fecha}`,
      origenTipo: target.origenTipo || 'Manual',
      origenId: target.origenId || target.id,
      estadoRegistro: 'Anulado',
      anuladoPor: actor,
      fechaAnulacion: nowIso,
      motivoAnulacion: reason,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    const linkedGasto = dataRef.current.gastos.find((g) => g.loteId === id);
    const annulledGasto: GastoItem | null = linkedGasto
      ? {
          ...linkedGasto,
          tipoOperacion: linkedGasto.tipoOperacion || 'Salario Producción',
          referenciaDocumental:
            linkedGasto.referenciaDocumental || `Lote ${target.fecha} (${target.producto})`,
          origenTipo: 'Producción',
          origenId: target.id,
          estadoRegistro: 'Anulado',
          anuladoPor: actor,
          fechaAnulacion: nowIso,
          motivoAnulacion: `Anulación de lote: ${reason}`,
          modificadoPor: actor,
          fechaModificacion: nowIso,
        }
      : null;

    setData((prev) => ({
      ...prev,
      produccion: prev.produccion.map((p) => (p.id === id ? annulledLote : p)),
      gastos: annulledGasto
        ? prev.gastos.map((g) => (g.id === annulledGasto.id ? annulledGasto : g))
        : prev.gastos,
    }));

    const targetPaths = annulledGasto
      ? [`produccion/${id}`, `gastos/${annulledGasto.id}`]
      : [`produccion/${id}`];
    enqueueSyncOp({
      label: `Anular lote ${target.producto} (${target.fecha})`,
      targetPaths,
      checkConflictPaths: targetPaths,
      payload: { kind: 'produccion_annul', lote: annulledLote, gasto: annulledGasto },
    });

    logAuditoria(
      'Anulación',
      'Producción',
      `Lote ${target.producto} (${target.fecha}) anulado`,
      `Motivo: ${reason}`
    );
    showToast('info', `Lote ${target.producto} (${target.fecha}) anulado y conservado en historial.`);
  };

  // ----------------------------------------------------
  // VENTAS
  // ----------------------------------------------------
  const getNextValeNumber = (): string => {
    let maxInt = 0;
    dataRef.current.ventas.forEach((v) => {
      const match = v.vale.match(/^\d+/);
      if (match) {
        const val = parseInt(match[0], 10);
        if (!isNaN(val) && val > maxInt) {
          maxInt = val;
        }
      }
    });
    return String(maxInt + 1);
  };

  const addVenta = (venta: Omit<VentaVale, 'id' | 'vale'>) => {
    const nextVale = getNextValeNumber();
    const newId = generateUniqueId('vnt');
    const cleanCliente = venta.cliente === 'Mostrador / Público general' ? 'Otros' : venta.cliente;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();

    const newVenta: VentaVale = {
      ...venta,
      id: newId,
      vale: nextVale,
      cliente: cleanCliente,
      formaPago: venta.formaPago || 'Efectivo',
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Venta',
      referenciaDocumental: `Vale #${nextVale}`,
      estadoRegistro: 'Activo',
      origenTipo: 'Manual',
      origenId: newId,
    };

    const numericNext = parseInt(nextVale, 10);
    const nextSiguiente = !isNaN(numericNext) ? numericNext + 1 : dataRef.current.meta.siguienteVale;

    setData((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        siguienteVale: nextSiguiente,
      },
      ventas: [newVenta, ...prev.ventas],
    }));

    enqueueSyncOp({
      label: `Nueva venta Vale #${newVenta.vale} - ${newVenta.cliente}`,
      targetPaths: [`ventas/${newVenta.id}`, 'config/meta'],
      payload: { kind: 'venta_create', venta: newVenta, nextSiguienteVale: nextSiguiente },
    });

    logAuditoria(
      'Creación',
      'Ventas',
      `Venta Vale #${newVenta.vale} registrada - Cliente: ${newVenta.cliente}`,
      `Total: ${newVenta.importeTotal}, Líneas: ${newVenta.lineas.length}`
    );
  };

  const updateVenta = (id: string, patch: Partial<VentaVale>) => {
    const target = dataRef.current.ventas.find((v) => v.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const updated: VentaVale = {
      ...target,
      ...patch,
      tipoOperacion: target.tipoOperacion || 'Venta',
      referenciaDocumental: target.referenciaDocumental || `Vale #${target.vale}`,
      estadoRegistro: target.estadoRegistro || 'Activo',
      origenTipo: target.origenTipo || 'Manual',
      origenId: target.origenId || target.id,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };
    if (updated.cliente === 'Mostrador / Público general') {
      updated.cliente = 'Otros';
    }

    setData((prev) => ({
      ...prev,
      ventas: prev.ventas.map((v) => (v.id === id ? updated : v)),
    }));
    enqueueSyncOp({
      label: `Editar venta Vale #${updated.vale}`,
      targetPaths: [`ventas/${updated.id}`],
      checkConflictPaths: [`ventas/${updated.id}`],
      payload: { kind: 'entity_set', col: 'ventas', entity: updated, isUpdate: true },
    });

    const diffStr = buildDiffDetails([
      ['Fecha', target.fecha, updated.fecha],
      ['Cliente', target.cliente, updated.cliente],
      ['FormaPago', target.formaPago || 'Efectivo', updated.formaPago || 'Efectivo'],
      ['Total', target.importeTotal, updated.importeTotal],
      ['Nota', target.nota || '', updated.nota || ''],
    ]);

    logAuditoria(
      'Modificación',
      'Ventas',
      `Venta Vale #${updated.vale} modificada - Cliente: ${updated.cliente}`,
      diffStr || `Importe total: ${updated.importeTotal}`
    );
  };

  const deleteVenta = (id: string, motivo?: string) => {
    const target = dataRef.current.ventas.find((v) => v.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const annulledVenta: VentaVale = {
      ...target,
      tipoOperacion: target.tipoOperacion || 'Venta',
      referenciaDocumental: target.referenciaDocumental || `Vale #${target.vale}`,
      origenTipo: target.origenTipo || 'Manual',
      origenId: target.origenId || target.id,
      estadoRegistro: 'Anulado',
      anuladoPor: actor,
      fechaAnulacion: nowIso,
      motivoAnulacion: (motivo || '').trim() || 'Anulación manual de venta',
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    setData((prev) => ({
      ...prev,
      ventas: prev.ventas.map((v) => (v.id === id ? annulledVenta : v)),
    }));
    enqueueSyncOp({
      label: `Anular venta Vale #${target.vale}`,
      targetPaths: [`ventas/${id}`],
      checkConflictPaths: [`ventas/${id}`],
      payload: { kind: 'entity_set', col: 'ventas', entity: annulledVenta, isUpdate: true },
    });

    logAuditoria(
      'Anulación',
      'Ventas',
      `Venta Vale #${target.vale} anulada`,
      `Motivo: ${annulledVenta.motivoAnulacion}`
    );
    showToast('info', `Vale #${target.vale} anulado y conservado en historial.`);
  };

  // ----------------------------------------------------
  // GASTOS
  // ----------------------------------------------------
  const addGasto = (gasto: Omit<GastoItem, 'id'>) => {
    const newId = generateUniqueId('gst');
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const newGasto: GastoItem = {
      ...gasto,
      id: newId,
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion:
        gasto.generadoPor === 'Producción'
          ? 'Salario Producción'
          : gasto.generadoPor === 'Reparto'
          ? 'Pago Reparto'
          : 'Gasto',
      referenciaDocumental: gasto.referenciaDocumental?.trim() || `Gasto ${gasto.fecha}`,
      estadoRegistro: 'Activo',
      origenTipo: gasto.generadoPor || 'Manual',
      origenId: gasto.loteId || gasto.repartoId || newId,
    };
    setData((prev) => ({
      ...prev,
      gastos: [newGasto, ...prev.gastos],
    }));
    enqueueSyncOp({
      label: `Nuevo gasto: ${newGasto.concepto || newGasto.categoria} (${newGasto.fecha})`,
      targetPaths: [`gastos/${newGasto.id}`],
      payload: { kind: 'entity_set', col: 'gastos', entity: newGasto, isUpdate: false },
    });

    logAuditoria(
      'Creación',
      'Gastos',
      `Gasto registrado: ${newGasto.concepto} (${newGasto.categoria})`,
      `Importe: ${newGasto.importe}, Pago: ${newGasto.formaPago}`
    );
  };

  const updateGasto = (id: string, patch: Partial<GastoItem>) => {
    const target = dataRef.current.gastos.find((g) => g.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const baseUpdated: GastoItem = target.generadoPor
      ? { ...target, fecha: patch.fecha || target.fecha, importe: patch.importe ?? target.importe }
      : { ...target, ...patch };
    const updated: GastoItem = {
      ...baseUpdated,
      tipoOperacion:
        baseUpdated.tipoOperacion ||
        (baseUpdated.generadoPor === 'Producción'
          ? 'Salario Producción'
          : baseUpdated.generadoPor === 'Reparto'
          ? 'Pago Reparto'
          : 'Gasto'),
      referenciaDocumental:
        patch.referenciaDocumental !== undefined
          ? patch.referenciaDocumental.trim() || `Gasto ${baseUpdated.fecha}`
          : baseUpdated.referenciaDocumental || `Gasto ${baseUpdated.fecha}`,
      estadoRegistro: baseUpdated.estadoRegistro || 'Activo',
      origenTipo: baseUpdated.origenTipo || baseUpdated.generadoPor || 'Manual',
      origenId: baseUpdated.origenId || baseUpdated.loteId || baseUpdated.repartoId || baseUpdated.id,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    setData((prev) => ({
      ...prev,
      gastos: prev.gastos.map((g) => (g.id === id ? updated : g)),
    }));
    enqueueSyncOp({
      label: `Editar gasto: ${updated.concepto}`,
      targetPaths: [`gastos/${updated.id}`],
      checkConflictPaths: [`gastos/${updated.id}`],
      payload: { kind: 'entity_set', col: 'gastos', entity: updated, isUpdate: true },
    });

    const diffStr = buildDiffDetails([
      ['Fecha', target.fecha, updated.fecha],
      ['Categoría', target.categoria, updated.categoria],
      ['Concepto', target.concepto, updated.concepto],
      ['Importe', target.importe, updated.importe],
      ['FormaPago', target.formaPago, updated.formaPago],
      ['Ref', target.referenciaDocumental || '', updated.referenciaDocumental || ''],
    ]);

    logAuditoria(
      'Modificación',
      'Gastos',
      `Gasto modificado: ${updated.concepto}`,
      diffStr || `Importe: ${updated.importe}`
    );
  };

  const deleteGasto = (id: string, motivo?: string) => {
    const target = dataRef.current.gastos.find((g) => g.id === id);
    if (!target || target.estadoRegistro === 'Anulado' || target.generadoPor) return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const annulledGasto: GastoItem = {
      ...target,
      tipoOperacion: target.tipoOperacion || 'Gasto',
      referenciaDocumental: target.referenciaDocumental || `Gasto ${target.fecha}`,
      origenTipo: target.origenTipo || 'Manual',
      origenId: target.origenId || target.id,
      estadoRegistro: 'Anulado',
      anuladoPor: actor,
      fechaAnulacion: nowIso,
      motivoAnulacion: (motivo || '').trim() || 'Anulación manual de gasto',
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    setData((prev) => ({
      ...prev,
      gastos: prev.gastos.map((g) => (g.id === id ? annulledGasto : g)),
    }));
    enqueueSyncOp({
      label: `Anular gasto: ${target.concepto}`,
      targetPaths: [`gastos/${id}`],
      checkConflictPaths: [`gastos/${id}`],
      payload: { kind: 'entity_set', col: 'gastos', entity: annulledGasto, isUpdate: true },
    });

    logAuditoria(
      'Anulación',
      'Gastos',
      `Gasto anulado: ${target.concepto}`,
      `Motivo: ${annulledGasto.motivoAnulacion}`
    );
    showToast('info', `Gasto "${target.concepto}" anulado y conservado en historial.`);
  };

  // ----------------------------------------------------
  // CAJA & REPARTOS
  // ----------------------------------------------------
  const marcarRepartoPagado = (repartoId: string, fechaPago: string) => {
    const reparto = dataRef.current.repartos.find((r) => r.id === repartoId);
    if (!reparto) return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const refDoc = `Reparto ${reparto.desde} al ${reparto.hasta}`;

    const adminExpense: GastoItem = {
      id: generateUniqueId(`gst-rep-${repartoId}-adm`),
      fecha: fechaPago,
      categoria: 'Salarios',
      concepto: 'Salario Administrador',
      importe: reparto.administrador,
      formaPago: 'Efectivo',
      tipoSalario: 'Administrador',
      repartoId,
      generadoPor: 'Reparto',
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Pago Reparto',
      referenciaDocumental: refDoc,
      estadoRegistro: 'Activo',
      origenTipo: 'Reparto',
      origenId: repartoId,
    };

    const tataoExpense: GastoItem = {
      id: generateUniqueId(`gst-rep-${repartoId}-tat`),
      fecha: fechaPago,
      categoria: 'Salarios',
      concepto: 'Salario Tatao',
      importe: reparto.tatao,
      formaPago: 'Efectivo',
      tipoSalario: 'Dueños',
      repartoId,
      generadoPor: 'Reparto',
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Pago Reparto',
      referenciaDocumental: refDoc,
      estadoRegistro: 'Activo',
      origenTipo: 'Reparto',
      origenId: repartoId,
    };

    const carlosExpense: GastoItem = {
      id: generateUniqueId(`gst-rep-${repartoId}-car`),
      fecha: fechaPago,
      categoria: 'Salarios',
      concepto: 'Salario Carlos',
      importe: reparto.carlos,
      formaPago: 'Efectivo',
      tipoSalario: 'Dueños',
      repartoId,
      generadoPor: 'Reparto',
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Pago Reparto',
      referenciaDocumental: refDoc,
      estadoRegistro: 'Activo',
      origenTipo: 'Reparto',
      origenId: repartoId,
    };

    const updatedReparto: RepartoSemanal = {
      ...reparto,
      estado: 'Pagado',
      fechaPago,
      formaPago: 'Efectivo',
      fechaRegistro: reparto.fechaRegistro || nowIso,
      usuarioResponsable: reparto.usuarioResponsable || actor,
      tipoOperacion: 'Pago Reparto',
      referenciaDocumental: refDoc,
      estadoRegistro: 'Activo',
      origenTipo: 'Reparto',
      origenId: repartoId,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    setData((prev) => ({
      ...prev,
      repartos: prev.repartos.map((r) => (r.id === repartoId ? updatedReparto : r)),
      gastos: [adminExpense, tataoExpense, carlosExpense, ...prev.gastos],
    }));

    enqueueSyncOp({
      label: `Pagar reparto ${reparto.desde} al ${reparto.hasta}`,
      targetPaths: [
        `repartos/${repartoId}`,
        `gastos/${adminExpense.id}`,
        `gastos/${tataoExpense.id}`,
        `gastos/${carlosExpense.id}`,
      ],
      checkConflictPaths: [`repartos/${repartoId}`],
      payload: {
        kind: 'reparto_pagar',
        reparto: updatedReparto,
        gastos: [adminExpense, tataoExpense, carlosExpense],
      },
    });

    logAuditoria(
      'Modificación',
      'Caja y Repartos',
      `Reparto semanal pagado: ${reparto.desde} al ${reparto.hasta}`,
      `Admin: ${reparto.administrador}, Tatao: ${reparto.tatao}, Carlos: ${reparto.carlos}`
    );
  };

  const deshacerRepartoPagado = (repartoId: string) => {
    const reparto = dataRef.current.repartos.find((r) => r.id === repartoId);
    if (!reparto) return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const refDoc = `Reparto ${reparto.desde} al ${reparto.hasta}`;

    const updatedReparto: RepartoSemanal = {
      ...reparto,
      estado: 'Pendiente',
      fechaPago: null,
      formaPago: 'No aplica',
      tipoOperacion: reparto.tipoOperacion || 'Pago Reparto',
      referenciaDocumental: reparto.referenciaDocumental || refDoc,
      estadoRegistro: 'Activo',
      origenTipo: 'Reparto',
      origenId: repartoId,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    const annulledGastos: GastoItem[] = dataRef.current.gastos
      .filter((g) => g.repartoId === repartoId && isActiveRecord(g))
      .map((g) => ({
        ...g,
        tipoOperacion: g.tipoOperacion || 'Pago Reparto',
        referenciaDocumental: g.referenciaDocumental || refDoc,
        origenTipo: 'Reparto',
        origenId: repartoId,
        estadoRegistro: 'Anulado',
        anuladoPor: actor,
        fechaAnulacion: nowIso,
        motivoAnulacion: 'Reversión de pago de reparto semanal',
        modificadoPor: actor,
        fechaModificacion: nowIso,
      }));
    const annulledMap = new Map(annulledGastos.map((g) => [g.id, g]));

    setData((prev) => ({
      ...prev,
      repartos: prev.repartos.map((r) => (r.id === repartoId ? updatedReparto : r)),
      gastos: prev.gastos.map((g) => annulledMap.get(g.id) || g),
    }));

    enqueueSyncOp({
      label: `Deshacer pago reparto ${reparto.desde} al ${reparto.hasta}`,
      targetPaths: [`repartos/${repartoId}`, ...annulledGastos.map((g) => `gastos/${g.id}`)],
      checkConflictPaths: [`repartos/${repartoId}`],
      payload: { kind: 'reparto_deshacer', reparto: updatedReparto, annulledGastos },
    });

    logAuditoria(
      'Anulación',
      'Caja y Repartos',
      `Pago de reparto revertido: ${reparto.desde} al ${reparto.hasta}`,
      'Salarios de reparto anulados en historial'
    );
    showToast('info', 'Pago de reparto revertido; los salarios generados quedaron anulados en el historial.');
  };

  const updateReglasReparto = (fondoPct: number, administradorPct: number, duenos: string[]) => {
    const current = dataRef.current;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const newMeta: MetaConfig = {
      ...current.meta,
      reparto: { fondoPct, administradorPct, duenos },
    };

    const updatedPending: RepartoSemanal[] = [];
    const updatedRepartos = current.repartos.map((r) => {
      if (r.estado === 'Pendiente') {
        const calc = calculateReparto(r.ganancia, fondoPct, administradorPct, duenos.length);
        const upd: RepartoSemanal = {
          ...r,
          administrador: calc.administrador,
          tatao: calc.cadaDueno,
          carlos: calc.cadaDueno,
          modificadoPor: actor,
          fechaModificacion: nowIso,
        };
        updatedPending.push(upd);
        return upd;
      }
      return r;
    });

    setData((prev) => ({
      ...prev,
      meta: newMeta,
      repartos: updatedRepartos,
    }));

    enqueueSyncOp({
      label: 'Actualizar reglas de reparto',
      targetPaths: ['config/meta', ...updatedPending.map((r) => `repartos/${r.id}`)],
      checkConflictPaths: ['config/meta'],
      payload: { kind: 'reparto_reglas', meta: newMeta, updatedRepartos: updatedPending },
    });

    const diffStr = buildDiffDetails([
      ['Fondo %', `${Math.round((current.meta.reparto?.fondoPct ?? 0.3) * 100)}%`, `${Math.round(fondoPct * 100)}%`],
      ['Admin %', `${Math.round((current.meta.reparto?.administradorPct ?? 0.2) * 100)}%`, `${Math.round(administradorPct * 100)}%`],
      ['Dueños', (current.meta.reparto?.duenos || []).join(', '), duenos.join(', ')],
    ]);
    logAuditoria(
      'Modificación',
      'Caja y Repartos',
      'Reglas de reparto semanal actualizadas',
      diffStr || `Pendientes recalculados: ${updatedPending.length}`
    );
  };

  const updateCajaConfig = (saldoInicial: number, fechaInicio: string) => {
    if (user && currentUserRole !== 'Administrador') {
      showToast('error', 'Solo un Administrador puede modificar el saldo inicial de Caja.');
      return;
    }
    const cleanSaldo = Number.isFinite(saldoInicial) && saldoInicial >= 0 ? saldoInicial : 0;
    const cleanFecha = (fechaInicio || '').trim() || dataRef.current.caja.fechaInicio || '2026-09-21';
    const prevCaja = dataRef.current.caja;
    const newCaja = {
      saldoInicial: cleanSaldo,
      fechaInicio: cleanFecha,
    };

    setData((prev) => ({
      ...prev,
      caja: newCaja,
    }));

    enqueueSyncOp({
      label: 'Actualizar saldo inicial de Caja',
      targetPaths: ['config/caja'],
      checkConflictPaths: ['config/caja'],
      payload: { kind: 'config_caja_save', caja: newCaja },
    });

    const diffStr = buildDiffDetails([
      ['Saldo Inicial', prevCaja.saldoInicial, cleanSaldo],
      ['Fecha Inicio', prevCaja.fechaInicio, cleanFecha],
    ]);
    logAuditoria(
      'Modificación',
      'Caja y Repartos',
      'Saldo inicial de Caja actualizado',
      diffStr || `Saldo: ${cleanSaldo} | Inicio: ${cleanFecha}`
    );
    showToast('success', 'Saldo inicial de Caja actualizado correctamente.');
  };

  // ----------------------------------------------------
  // ALMACÉN
  // ----------------------------------------------------
  const addAlmacenItem = (item: Omit<AlmacenItem, 'id' | 'codigo' | 'movimientos'>) => {
    const currentAlmacen = dataRef.current.almacen;
    const maxNum = currentAlmacen.reduce((max, a) => {
      const match = /^MP-(\d+)$/i.exec(a.codigo || '');
      const n = match ? parseInt(match[1], 10) : 0;
      return n > max ? n : max;
    }, currentAlmacen.length);
    const nextNum = maxNum + 1;
    const codigo = `MP-${String(nextNum).padStart(4, '0')}`;
    const newId = generateUniqueId('alm');

    const initialMovement = {
      id: generateUniqueId('mov'),
      fecha: item.fechaConteo,
      tipo: 'Entrada' as const,
      cantidad: item.existencia,
      saldoResultante: item.existencia,
      concepto: 'Inventario Inicial',
      comprobante: 'INICIAL',
    };

    const newItem: AlmacenItem = {
      ...item,
      id: newId,
      codigo,
      movimientos: [initialMovement],
    };

    setData((prev) => ({
      ...prev,
      almacen: [newItem, ...prev.almacen],
    }));

    enqueueSyncOp({
      label: `Nuevo material almacén: ${newItem.producto}`,
      targetPaths: [`almacen/${newItem.id}`],
      payload: { kind: 'entity_set', col: 'almacen', entity: newItem, isUpdate: false },
    });

    logAuditoria(
      'Creación',
      'Almacén',
      `Material creado: ${newItem.producto}${newItem.marca ? ` (${newItem.marca})` : ''}`,
      `Código: ${newItem.codigo} | Existencia inicial: ${newItem.existencia} ${newItem.unidad} | Precio: ${newItem.precio}`
    );
  };

  const updateAlmacenItem = (id: string, patch: Partial<AlmacenItem>) => {
    const target = dataRef.current.almacen.find((a) => a.id === id);
    if (!target) return;

    const actor = getActorEmail();
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);
    let nextMovimientos = patch.movimientos ?? target.movimientos ?? [];

    // Si la existencia cambia directamente desde edición y no se inyectó movimiento nuevo, registrar ajuste en Kardex
    if (
      patch.existencia !== undefined &&
      Math.abs(patch.existencia - target.existencia) > 0.0001 &&
      (!patch.movimientos || patch.movimientos.length === (target.movimientos || []).length)
    ) {
      const delta = Number((patch.existencia - target.existencia).toFixed(4));
      const adjMov = {
        id: generateUniqueId('mov'),
        fecha: patch.fechaConteo || todayIso,
        tipo: (delta > 0 ? 'Entrada' : 'Salida') as 'Entrada' | 'Salida',
        cantidad: Math.abs(delta),
        saldoResultante: patch.existencia,
        concepto: `Ajuste directo por edición (${target.existencia} -> ${patch.existencia})`,
        comprobante: 'AJUSTE-EDIT',
        fechaRegistro: nowIso,
        usuarioResponsable: actor,
      };
      nextMovimientos = [adjMov, ...nextMovimientos];
    }

    const updated: AlmacenItem = {
      ...target,
      ...patch,
      movimientos: nextMovimientos,
    };

    setData((prev) => ({
      ...prev,
      almacen: prev.almacen.map((a) => (a.id === id ? updated : a)),
    }));
    enqueueSyncOp({
      label: `Editar material almacén: ${updated.producto}`,
      targetPaths: [`almacen/${updated.id}`],
      checkConflictPaths: [`almacen/${updated.id}`],
      payload: { kind: 'entity_set', col: 'almacen', entity: updated, isUpdate: true },
    });

    const diffStr = buildDiffDetails([
      ['Producto', target.producto, updated.producto],
      ['Marca', target.marca || '', updated.marca || ''],
      ['Existencia', target.existencia, updated.existencia],
      ['StockMínimo', target.stockMinimo ?? '—', updated.stockMinimo ?? '—'],
      ['Precio', target.precio, updated.precio],
    ]);
    logAuditoria(
      'Modificación',
      'Almacén',
      `Material actualizado: ${updated.producto}`,
      diffStr || `Código: ${updated.codigo}`
    );
  };

  const deleteAlmacenItem = (id: string) => {
    const target = dataRef.current.almacen.find((a) => a.id === id);
    setData((prev) => ({
      ...prev,
      almacen: prev.almacen.filter((a) => a.id !== id),
    }));
    enqueueSyncOp({
      label: `Eliminar material almacén: ${target?.producto || id}`,
      targetPaths: [`almacen/${id}`],
      checkConflictPaths: [`almacen/${id}`],
      payload: { kind: 'entity_delete', col: 'almacen', entityId: id },
    });

    if (target) {
      logAuditoria(
        'Eliminación',
        'Almacén',
        `Material eliminado: ${target.producto}${target.marca ? ` (${target.marca})` : ''}`,
        `Código: ${target.codigo} | Existencia al eliminar: ${target.existencia} ${target.unidad}`
      );
    }
  };

  const addMovimientoAlmacen = (
    itemId: string,
    tipo: 'Entrada' | 'Salida',
    cantidad: number,
    concepto: string,
    comprobante = '',
    fecha?: string,
    options?: { allowExcessAdjustment?: boolean; justificacion?: string }
  ): { ok: boolean; message?: string } => {
    const item = dataRef.current.almacen.find((a) => a.id === itemId);
    if (!item) {
      return { ok: false, message: 'No se encontró la materia prima en Almacén.' };
    }
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      return { ok: false, message: 'La cantidad del movimiento debe ser mayor que cero.' };
    }

    const movFecha = fecha || new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();

    if (tipo === 'Salida' && cantidad > item.existencia + 1e-9) {
      const canAuthorize = !user || currentUserRole === 'Administrador' || currentUserRole === 'Operador';
      const cleanJustificacion = (options?.justificacion || '').trim();
      if (!options?.allowExcessAdjustment || !cleanJustificacion || !canAuthorize) {
        const msg =
          !canAuthorize
            ? 'Tu rol no permite autorizar salidas superiores a la existencia disponible.'
            : `Salida rechazada: intentas retirar ${cantidad} ${item.unidad} de "${item.producto}", pero solo hay ${item.existencia} ${item.unidad}. Autoriza el ajuste con justificación escrita para continuar.`;
        showToast('error', msg, 5000);
        return { ok: false, message: msg };
      }

      const faltante = Number((cantidad - item.existencia).toFixed(4));
      const adjustmentMov = {
        id: generateUniqueId('mov'),
        fecha: movFecha,
        tipo: 'Entrada' as const,
        cantidad: faltante,
        saldoResultante: cantidad,
        concepto: `Ajuste previo autorizado (${currentUserRole || 'Operador'}): ${cleanJustificacion}`,
        comprobante: comprobante || 'AJUSTE-AUT',
        fechaRegistro: nowIso,
        usuarioResponsable: actor,
      };
      const salidaMov = {
        id: generateUniqueId('mov'),
        fecha: movFecha,
        tipo: 'Salida' as const,
        cantidad,
        saldoResultante: 0,
        concepto: `${concepto} [Exceso autorizado: ${cleanJustificacion}]`,
        comprobante,
        fechaRegistro: nowIso,
        usuarioResponsable: actor,
      };

      const updatedItem: AlmacenItem = {
        ...item,
        existencia: 0,
        movimientos: [salidaMov, adjustmentMov, ...item.movimientos],
      };

      setData((prev) => ({
        ...prev,
        almacen: prev.almacen.map((a) => (a.id === itemId ? updatedItem : a)),
      }));
      enqueueSyncOp({
        label: `Salida con ajuste autorizado (${item.producto}): ${cantidad}`,
        targetPaths: [`almacen/${updatedItem.id}`],
        checkConflictPaths: [`almacen/${updatedItem.id}`],
        payload: { kind: 'entity_set', col: 'almacen', entity: updatedItem, isUpdate: true },
      });

      logAuditoria(
        'Modificación',
        'Almacén',
        `Salida con ajuste autorizado en ${item.producto}: ${cantidad} ${item.unidad}`,
        `Existencia previa: ${item.existencia} -> 0 | Faltante regularizado: +${faltante} | Justificación: ${cleanJustificacion}`
      );
      return { ok: true };
    }

    const newStock =
      tipo === 'Entrada'
        ? Number((item.existencia + cantidad).toFixed(4))
        : Math.max(0, Number((item.existencia - cantidad).toFixed(4)));

    const newMov = {
      id: generateUniqueId('mov'),
      fecha: movFecha,
      tipo,
      cantidad,
      saldoResultante: newStock,
      concepto,
      comprobante,
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
    };

    const updatedItem: AlmacenItem = {
      ...item,
      existencia: newStock,
      movimientos: [newMov, ...item.movimientos],
    };

    setData((prev) => ({
      ...prev,
      almacen: prev.almacen.map((a) => (a.id === itemId ? updatedItem : a)),
    }));
    enqueueSyncOp({
      label: `${tipo} almacén (${item.producto}): ${cantidad}`,
      targetPaths: [`almacen/${updatedItem.id}`],
      checkConflictPaths: [`almacen/${updatedItem.id}`],
      payload: { kind: 'entity_set', col: 'almacen', entity: updatedItem, isUpdate: true },
    });

    logAuditoria(
      'Modificación',
      'Almacén',
      `${tipo} de ${item.producto}: ${cantidad} ${item.unidad}`,
      `Existencia: ${item.existencia} -> ${newStock} | Concepto: ${concepto}`
    );
    return { ok: true };
  };

  const revertirMovimientoAlmacen = (itemId: string, movId: string) => {
    const item = dataRef.current.almacen.find((a) => a.id === itemId);
    if (!item) return;
    const targetMov = item.movimientos.find((m) => m.id === movId);
    if (!targetMov) return;

    const newStock =
      targetMov.tipo === 'Entrada'
        ? Math.max(0, Number((item.existencia - targetMov.cantidad).toFixed(4)))
        : Number((item.existencia + targetMov.cantidad).toFixed(4));

    const updatedItem: AlmacenItem = {
      ...item,
      existencia: newStock,
      movimientos: item.movimientos.filter((m) => m.id !== movId),
    };

    setData((prev) => ({
      ...prev,
      almacen: prev.almacen.map((a) => (a.id === itemId ? updatedItem : a)),
    }));
    enqueueSyncOp({
      label: `Revertir movimiento almacén: ${item.producto}`,
      targetPaths: [`almacen/${updatedItem.id}`],
      checkConflictPaths: [`almacen/${updatedItem.id}`],
      payload: { kind: 'entity_set', col: 'almacen', entity: updatedItem, isUpdate: true },
    });

    logAuditoria(
      'Anulación',
      'Almacén',
      `Movimiento revertido en ${item.producto}: ${targetMov.tipo} ${targetMov.cantidad} ${item.unidad}`,
      `Existencia: ${item.existencia} -> ${newStock} | Concepto original: ${targetMov.concepto}`
    );
  };

  // ----------------------------------------------------
  // CLIENTES
  // ----------------------------------------------------
  const addCliente = (cli: Omit<Cliente, 'id'>) => {
    const newId = generateUniqueId('cli');
    const cleanNombre = cli.nombre === 'Mostrador / Público general' ? 'Otros' : cli.nombre;
    const newCliente: Cliente = {
      ...cli,
      nombre: cleanNombre,
      id: newId,
    };
    setData((prev) => ({
      ...prev,
      clientes: [...prev.clientes, newCliente],
    }));
    enqueueSyncOp({
      label: `Nuevo cliente: ${newCliente.nombre}`,
      targetPaths: [`clientes/${newCliente.id}`],
      payload: { kind: 'entity_set', col: 'clientes', entity: newCliente, isUpdate: false },
    });
    logAuditoria(
      'Creación',
      'Clientes',
      `Cliente registrado: ${newCliente.nombre}`,
      `Tel: ${newCliente.telefono || '—'}`
    );
  };

  const updateCliente = (id: string, patch: Partial<Cliente>) => {
    const current = dataRef.current;
    const target = current.clientes.find((c) => c.id === id);
    if (!target) return;

    const oldName = target.nombre;
    const nextRawName = patch.nombre ?? oldName ?? '';
    const cleanNewName = nextRawName === 'Mostrador / Público general' ? 'Otros' : nextRawName;
    const updatedCli: Cliente = { ...target, ...patch, nombre: cleanNewName };

    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const shouldRenameRefs = Boolean(oldName && cleanNewName && oldName !== cleanNewName);
    const affectedVentas = shouldRenameRefs
      ? current.ventas
          .filter((v) => v.cliente === oldName)
          .map((v) => ({ ...v, cliente: cleanNewName, modificadoPor: actor, fechaModificacion: nowIso }))
      : [];
    const affectedFacturas = shouldRenameRefs
      ? (current.facturas || [])
          .filter((f) => f.cliente === oldName)
          .map((f) => ({ ...f, cliente: cleanNewName, modificadoPor: actor, fechaModificacion: nowIso }))
      : [];

    setData((prev) => ({
      ...prev,
      clientes: prev.clientes.map((c) => (c.id === id ? updatedCli : c)),
      ventas: shouldRenameRefs
        ? prev.ventas.map((v) =>
            v.cliente === oldName
              ? { ...v, cliente: cleanNewName, modificadoPor: actor, fechaModificacion: nowIso }
              : v
          )
        : prev.ventas,
      facturas: shouldRenameRefs
        ? (prev.facturas || []).map((f) =>
            f.cliente === oldName
              ? { ...f, cliente: cleanNewName, modificadoPor: actor, fechaModificacion: nowIso }
              : f
          )
        : prev.facturas,
    }));

    enqueueSyncOp({
      label: `Editar cliente: ${updatedCli.nombre}`,
      targetPaths: [
        `clientes/${updatedCli.id}`,
        ...affectedVentas.map((v) => `ventas/${v.id}`),
        ...affectedFacturas.map((f) => `facturas/${f.id}`),
      ],
      checkConflictPaths: [`clientes/${updatedCli.id}`],
      payload: {
        kind: 'cliente_save_refs',
        cliente: updatedCli,
        updatedVentas: affectedVentas,
        updatedFacturas: affectedFacturas,
      },
    });

    const diffStr = buildDiffDetails([
      ['Nombre', target.nombre, updatedCli.nombre],
      ['Teléfono', target.telefono, updatedCli.telefono],
      ['CI', target.ci || '', updatedCli.ci || ''],
      ['Dirección', target.direccion || '', updatedCli.direccion || ''],
    ]);
    logAuditoria(
      'Modificación',
      'Clientes',
      `Cliente modificado: ${updatedCli.nombre}`,
      diffStr || (shouldRenameRefs ? `Refs actualizadas: ${affectedVentas.length} ventas, ${affectedFacturas.length} facturas` : undefined)
    );
  };

  const deleteCliente = (id: string) => {
    const target = dataRef.current.clientes.find((c) => c.id === id);
    setData((prev) => ({
      ...prev,
      clientes: prev.clientes.filter((c) => c.id !== id),
    }));
    enqueueSyncOp({
      label: `Eliminar cliente: ${target?.nombre || id}`,
      targetPaths: [`clientes/${id}`],
      checkConflictPaths: [`clientes/${id}`],
      payload: { kind: 'entity_delete', col: 'clientes', entityId: id },
    });
    if (target) {
      logAuditoria('Eliminación', 'Clientes', `Cliente eliminado: ${target.nombre}`, `ID: ${id}`);
    }
  };

  // ----------------------------------------------------
  // PRODUCTOS & PRECIOS
  // ----------------------------------------------------
  const addProducto = (prod: {
    nombre: string;
    precioVenta: number;
    fechaInicio: string;
    vigenteHasta?: string | null;
    activo?: boolean;
  }) => {
    const newId = generateUniqueId('prod');
    const newProd: Producto = {
      id: newId,
      nombre: prod.nombre,
      costoUnitario: null,
      precioVigente: prod.precioVenta,
      activo: prod.activo !== false,
      historicoPrecios: [
        {
          precio: prod.precioVenta,
          desde: prod.fechaInicio,
          hasta: prod.vigenteHasta || null,
        },
      ],
    };
    setData((prev) => ({
      ...prev,
      productos: [...prev.productos, newProd],
    }));
    enqueueSyncOp({
      label: `Nuevo producto: ${newProd.nombre}`,
      targetPaths: [`productos/${newProd.id}`],
      payload: { kind: 'entity_set', col: 'productos', entity: newProd, isUpdate: false },
    });
    logAuditoria(
      'Creación',
      'Productos y Precios',
      `Producto creado: ${newProd.nombre}`,
      `Precio vigente: ${newProd.precioVigente} | Activo: ${newProd.activo ? 'Sí' : 'No'}`
    );
  };

  const updateProductoActivo = (id: string, activo: boolean) => {
    const target = dataRef.current.productos.find((p) => p.id === id);
    if (!target) return;
    const updated = { ...target, activo };
    setData((prev) => ({
      ...prev,
      productos: prev.productos.map((p) => (p.id === id ? updated : p)),
    }));
    enqueueSyncOp({
      label: `${activo ? 'Activar' : 'Desactivar'} producto: ${updated.nombre}`,
      targetPaths: [`productos/${updated.id}`],
      checkConflictPaths: [`productos/${updated.id}`],
      payload: { kind: 'entity_set', col: 'productos', entity: updated, isUpdate: true },
    });
    logAuditoria(
      'Modificación',
      'Productos y Precios',
      `Estado de producto actualizado: ${updated.nombre}`,
      buildDiffDetails([['Activo', target.activo !== false, activo]])
    );
  };

  const updatePrecioProducto = (
    id: string,
    nuevoPrecio: number,
    fechaInicio: string,
    vigenteHasta: string | null = null
  ) => {
    const prod = dataRef.current.productos.find((p) => p.id === id);
    if (!prod) return;

    const startDate = new Date(fechaInicio + 'T12:00:00');
    startDate.setDate(startDate.getDate() - 1);
    const y = startDate.getFullYear();
    const m = String(startDate.getMonth() + 1).padStart(2, '0');
    const d = String(startDate.getDate()).padStart(2, '0');
    const dayBefore = `${y}-${m}-${d}`;

    const updatedHistory = prod.historicoPrecios.map((h) =>
      h.hasta === null ? { ...h, hasta: dayBefore } : h
    );
    updatedHistory.push({
      precio: nuevoPrecio,
      desde: fechaInicio,
      hasta: vigenteHasta || null,
    });

    const updatedProd: Producto = {
      ...prod,
      precioVigente: nuevoPrecio,
      historicoPrecios: updatedHistory,
    };

    setData((prev) => ({
      ...prev,
      productos: prev.productos.map((p) => (p.id === id ? updatedProd : p)),
    }));
    enqueueSyncOp({
      label: `Actualizar precio ${updatedProd.nombre} -> ${nuevoPrecio}`,
      targetPaths: [`productos/${updatedProd.id}`],
      checkConflictPaths: [`productos/${updatedProd.id}`],
      payload: { kind: 'entity_set', col: 'productos', entity: updatedProd, isUpdate: true },
    });
    logAuditoria(
      'Modificación',
      'Productos y Precios',
      `Precio de venta actualizado: ${updatedProd.nombre}`,
      `Precio: ${prod.precioVigente} -> ${nuevoPrecio} | Vigencia desde: ${fechaInicio}`
    );
  };

  const updateCostoUnitario = (id: string, costoUnitario: number | null) => {
    const target = dataRef.current.productos.find((p) => p.id === id);
    if (!target) return;
    const updated = { ...target, costoUnitario };
    setData((prev) => ({
      ...prev,
      productos: prev.productos.map((p) => (p.id === id ? updated : p)),
    }));
    enqueueSyncOp({
      label: `Actualizar costo unitario: ${updated.nombre}`,
      targetPaths: [`productos/${updated.id}`],
      checkConflictPaths: [`productos/${updated.id}`],
      payload: { kind: 'entity_set', col: 'productos', entity: updated, isUpdate: true },
    });
    logAuditoria(
      'Modificación',
      'Productos y Precios',
      `Costo unitario actualizado: ${updated.nombre}`,
      buildDiffDetails([['CostoUnitario', target.costoUnitario ?? 'N/D', costoUnitario ?? 'N/D']])
    );
  };

  const updateParametrosProducto = (
    productoNombre: string,
    pagoTrabajador: number,
    gananciaUnidad: number,
    desde: string
  ) => {
    const current = dataRef.current;
    const prevPago = current.meta.pagoPorDulceTrabajador?.[productoNombre] ?? 0;
    const newPagos = {
      ...current.meta.pagoPorDulceTrabajador,
      [productoNombre]: pagoTrabajador,
    };
    const existingGanancias = current.meta.gananciaPorUnidad || [];
    const newGananciaEntry = {
      producto: productoNombre,
      desde,
      valor: productoNombre === 'Masas' ? 0 : gananciaUnidad,
    };
    const newMeta: MetaConfig = {
      ...current.meta,
      pagoPorDulceTrabajador: newPagos,
      gananciaPorUnidad: [...existingGanancias, newGananciaEntry],
    };

    setData((prev) => ({
      ...prev,
      meta: newMeta,
    }));
    enqueueSyncOp({
      label: `Actualizar parámetros de ${productoNombre}`,
      targetPaths: ['config/meta'],
      checkConflictPaths: ['config/meta'],
      payload: { kind: 'config_meta_save', meta: newMeta },
    });
    logAuditoria(
      'Modificación',
      'Precios y Parámetros',
      `Parámetros económicos actualizados: ${productoNombre}`,
      `Pago trabajador: ${prevPago} -> ${pagoTrabajador} | Ganancia unidad desde ${desde}: ${newGananciaEntry.valor}`
    );
  };

  // ----------------------------------------------------
  // FACTURAS
  // ----------------------------------------------------
  const getNextFacturaNumber = (): string => {
    const list = dataRef.current.facturas || [];
    let max = 0;
    list.forEach((f) => {
      const match = f.numero.match(/FAC-(\d+)/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (!isNaN(n) && n > max) max = n;
      }
    });
    return `FAC-${String(max + 1).padStart(3, '0')}`;
  };

  const addFactura = (factura: Omit<FacturaItem, 'id'>): { ok: boolean; message?: string } => {
    const requestedVales = factura.valesIncluidos || [];
    const activeFacturas = (dataRef.current.facturas || []).filter(isActiveRecord);
    const duplicateHits: string[] = [];
    requestedVales.forEach((vId) => {
      const existingFac = activeFacturas.find((f) => (f.valesIncluidos || []).includes(vId));
      if (existingFac) {
        const vObj = dataRef.current.ventas.find((v) => v.id === vId);
        duplicateHits.push(`Vale #${vObj?.vale || vId} (ya en ${existingFac.numero})`);
      }
    });

    if (duplicateHits.length > 0) {
      const msg = `No se puede emitir la factura: ${duplicateHits.join(', ')} ya fue facturado.`;
      showToast('error', msg, 5000);
      return { ok: false, message: msg };
    }

    const newId = generateUniqueId('fac');
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();

    const includedSales = dataRef.current.ventas.filter((v) =>
      requestedVales.includes(v.id)
    );
    const paymentMethods = new Set(
      includedSales.map((v) => v.formaPago || 'Efectivo')
    );
    const resolvedFormaPago: FacturaItem['formaPago'] =
      factura.formaPago ||
      (paymentMethods.size === 0
        ? 'No aplica'
        : paymentMethods.size === 1
        ? (Array.from(paymentMethods)[0] as 'Efectivo' | 'Transferencia')
        : 'Mixto');

    const newFactura: FacturaItem = {
      ...factura,
      id: newId,
      formaPago: resolvedFormaPago,
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Facturación',
      referenciaDocumental: factura.numero,
      estadoRegistro: 'Activo',
      origenTipo: requestedVales.length > 0 ? 'Venta' : 'Manual',
      origenId: requestedVales[0] || newId,
    };
    setData((prev) => ({
      ...prev,
      facturas: [newFactura, ...(prev.facturas || [])],
    }));
    enqueueSyncOp({
      label: `Nueva factura ${newFactura.numero} - ${newFactura.cliente}`,
      targetPaths: [`facturas/${newFactura.id}`],
      payload: { kind: 'entity_set', col: 'facturas', entity: newFactura, isUpdate: false },
    });

    logAuditoria(
      'Creación',
      'Facturación',
      `Factura emitida #${newFactura.numero} - Cliente: ${newFactura.cliente}`,
      `Importe: ${newFactura.importeTotal}, Pago: ${resolvedFormaPago}, Vales incluidos: ${requestedVales.length}`
    );
    return { ok: true };
  };

  const deleteFactura = (id: string, motivo?: string) => {
    const target = (dataRef.current.facturas || []).find((f) => f.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();

    const annulledFactura: FacturaItem = {
      ...target,
      tipoOperacion: target.tipoOperacion || 'Facturación',
      referenciaDocumental: target.referenciaDocumental || target.numero,
      origenTipo: target.origenTipo || (target.valesIncluidos?.length ? 'Venta' : 'Manual'),
      origenId: target.origenId || target.valesIncluidos?.[0] || target.id,
      estadoRegistro: 'Anulado',
      anuladoPor: actor,
      fechaAnulacion: nowIso,
      motivoAnulacion: (motivo || '').trim() || 'Anulación manual de factura',
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    setData((prev) => ({
      ...prev,
      facturas: (prev.facturas || []).map((f) => (f.id === id ? annulledFactura : f)),
    }));
    enqueueSyncOp({
      label: `Anular factura ${target.numero}`,
      targetPaths: [`facturas/${id}`],
      checkConflictPaths: [`facturas/${id}`],
      payload: { kind: 'entity_set', col: 'facturas', entity: annulledFactura, isUpdate: true },
    });

    logAuditoria(
      'Anulación',
      'Facturación',
      `Factura #${target.numero} anulada`,
      `Motivo: ${annulledFactura.motivoAnulacion}`
    );
    showToast('info', `Factura ${target.numero} anulada y conservada en historial.`);
  };

  // ----------------------------------------------------
  // JUSTIFICACIONES DE CONCILIACIÓN
  // ----------------------------------------------------
  const addJustificacion = (fecha: string, nota: string, producto?: string) => {
    const newId = generateUniqueId('just');
    const newJust: JustificacionDiferencia = {
      id: newId,
      fecha,
      producto: producto || undefined,
      nota,
      fechaRegistro: new Date().toISOString(),
    };

    const existing = dataRef.current.justificaciones || [];
    const replacedIds = existing
      .filter((j) => j.fecha === fecha && (j.producto || '') === (producto || ''))
      .map((j) => j.id);
    const updated = [
      newJust,
      ...existing.filter((j) => !(j.fecha === fecha && (j.producto || '') === (producto || ''))),
    ];

    try {
      localStorage.setItem('dulceria_tatao_justificaciones', JSON.stringify(updated));
    } catch {}

    setData((prev) => ({
      ...prev,
      justificaciones: updated,
    }));

    enqueueSyncOp({
      label: `Justificación conciliación (${fecha})`,
      targetPaths: [`justificaciones/${newJust.id}`],
      payload: { kind: 'justificacion_replace', newJust, replacedIds },
    });

    logAuditoria(
      'Creación',
      'Alertas y Conciliación',
      `Justificación registrada (${fecha}${producto ? ` - ${producto}` : ''})`,
      nota
    );
  };

  const updateJustificacion = (id: string, nota: string) => {
    const target = (dataRef.current.justificaciones || []).find((j) => j.id === id);
    if (!target) return;
    const updatedJust = { ...target, nota, fechaRegistro: new Date().toISOString() };
    const updated = (dataRef.current.justificaciones || []).map((j) => (j.id === id ? updatedJust : j));

    try {
      localStorage.setItem('dulceria_tatao_justificaciones', JSON.stringify(updated));
    } catch {}

    setData((prev) => ({ ...prev, justificaciones: updated }));
    enqueueSyncOp({
      label: `Editar justificación (${updatedJust.fecha})`,
      targetPaths: [`justificaciones/${updatedJust.id}`],
      checkConflictPaths: [`justificaciones/${updatedJust.id}`],
      payload: { kind: 'entity_set', col: 'justificaciones', entity: updatedJust, isUpdate: true },
    });

    logAuditoria(
      'Modificación',
      'Alertas y Conciliación',
      `Justificación editada (${updatedJust.fecha})`,
      buildDiffDetails([['Nota', target.nota, nota]])
    );
  };

  const deleteJustificacion = (id: string) => {
    const target = (dataRef.current.justificaciones || []).find((j) => j.id === id);
    const updated = (dataRef.current.justificaciones || []).filter((j) => j.id !== id);
    try {
      localStorage.setItem('dulceria_tatao_justificaciones', JSON.stringify(updated));
    } catch {}
    setData((prev) => ({ ...prev, justificaciones: updated }));
    enqueueSyncOp({
      label: `Eliminar justificación (${id})`,
      targetPaths: [`justificaciones/${id}`],
      checkConflictPaths: [`justificaciones/${id}`],
      payload: { kind: 'entity_delete', col: 'justificaciones', entityId: id },
    });

    if (target) {
      logAuditoria(
        'Eliminación',
        'Alertas y Conciliación',
        `Justificación eliminada (${target.fecha})`,
        target.nota
      );
    }
  };

  // ----------------------------------------------------
  // SUBMENÚ 2: RECETAS
  // ----------------------------------------------------
  const addReceta = (rec: Omit<Receta, 'id'>) => {
    const newId = generateUniqueId('rec');
    const newRec: Receta = {
      ...rec,
      id: newId,
      fechaCreacion: new Date().toISOString(),
    };
    setData((prev) => ({
      ...prev,
      recetas: [newRec, ...(prev.recetas || [])],
    }));
    enqueueSyncOp({
      label: `Nueva receta: ${newRec.nombre}`,
      targetPaths: [`recetas/${newRec.id}`],
      payload: { kind: 'entity_set', col: 'recetas', entity: newRec, isUpdate: false },
    });
    logAuditoria(
      'Creación',
      'Recetas',
      `Receta creada: ${newRec.nombre}`,
      `Ingredientes: ${newRec.ingredientes.length} | Rinde: ${newRec.unidadesRinde || 0} u. | Costo total: ${newRec.costoTotal}`
    );
  };

  const updateReceta = (id: string, patch: Partial<Receta>) => {
    const target = (dataRef.current.recetas || []).find((r) => r.id === id);
    if (!target) return;
    const updated = { ...target, ...patch };
    setData((prev) => ({
      ...prev,
      recetas: (prev.recetas || []).map((r) => (r.id === id ? updated : r)),
    }));
    enqueueSyncOp({
      label: `Editar receta: ${updated.nombre}`,
      targetPaths: [`recetas/${updated.id}`],
      checkConflictPaths: [`recetas/${updated.id}`],
      payload: { kind: 'entity_set', col: 'recetas', entity: updated, isUpdate: true },
    });

    const diffStr = buildDiffDetails([
      ['Nombre', target.nombre, updated.nombre],
      ['Rinde', target.unidadesRinde ?? 0, updated.unidadesRinde ?? 0],
      ['CostoTotal', target.costoTotal, updated.costoTotal],
      ['CostoUnitario', target.costoUnitario ?? 0, updated.costoUnitario ?? 0],
      ['Ingredientes', target.ingredientes.length, updated.ingredientes.length],
    ]);
    logAuditoria(
      'Modificación',
      'Recetas',
      `Receta actualizada: ${updated.nombre}`,
      diffStr || `ID: ${updated.id}`
    );
  };

  const deleteReceta = (id: string) => {
    const target = (dataRef.current.recetas || []).find((r) => r.id === id);
    setData((prev) => ({
      ...prev,
      recetas: (prev.recetas || []).filter((r) => r.id !== id),
    }));
    enqueueSyncOp({
      label: `Eliminar receta: ${target?.nombre || id}`,
      targetPaths: [`recetas/${id}`],
      checkConflictPaths: [`recetas/${id}`],
      payload: { kind: 'entity_delete', col: 'recetas', entityId: id },
    });
    if (target) {
      logAuditoria('Eliminación', 'Recetas', `Receta eliminada: ${target.nombre}`, `ID: ${id}`);
    }
  };

  useEffect(() => {
    if (!isFirestoreReady || !hasServerRecetas || !hasServerAlmacen || accessStatus !== 'authorized') {
      return;
    }
    if (currentUserRole !== 'Administrador' && currentUserRole !== 'Operador') return;

    const syncKey = 'tatao_sync_recetas_patch_v5';
    try {
      if (localStorage.getItem(syncKey)) return;
    } catch {
      // ignore
    }

    const currentRecetas = [...(dataRef.current.recetas || [])];
    const currentAlmacen = [...(dataRef.current.almacen || [])];

    const normalizeName = (s: string) =>
      (s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();

    // 1. Asegurar que Huevo exista en Almacén (130 por unidad) sin duplicarlo
    let workingAlmacen = [...currentAlmacen];
    let huevoMat = workingAlmacen.find(
      (m) => m.id === 'alm-huevo' || normalizeName(m.producto).includes('huevo')
    );
    const presetAlmacen = (initialJson as unknown as AppData).almacen || [];
    if (!huevoMat) {
      const presetHuevo = presetAlmacen.find((m) => m.id === 'alm-huevo');
      if (presetHuevo) {
        huevoMat = presetHuevo;
        workingAlmacen = [presetHuevo, ...workingAlmacen];
        setData((prev) => {
          const exists = (prev.almacen || []).some(
            (m) => m.id === presetHuevo.id || normalizeName(m.producto).includes('huevo')
          );
          if (exists) return prev;
          return {
            ...prev,
            almacen: [presetHuevo, ...(prev.almacen || [])],
          };
        });
        enqueueSyncOp({
          label: `Nuevo material almacén: ${presetHuevo.producto}`,
          targetPaths: [`almacen/${presetHuevo.id}`],
          payload: { kind: 'entity_set', col: 'almacen', entity: presetHuevo, isUpdate: false },
        });
      }
    }

    const findAlmacenMatch = (materialId: string, materialNombre: string): AlmacenItem | undefined => {
      const byId = workingAlmacen.find((m) => m.id === materialId);
      if (byId) return byId;

      const fullTarget = normalizeName(materialNombre);
      const exactLabelMatches = workingAlmacen.filter((m) => {
        const label = m.marca ? `${m.producto} — ${m.marca}` : m.producto;
        return normalizeName(label) === fullTarget || normalizeName(m.producto) === fullTarget;
      });
      if (exactLabelMatches.length > 0) {
        return exactLabelMatches.find((m) => (Number(m.existencia) || 0) > 0) || exactLabelMatches[0];
      }

      const baseTarget = normalizeName(materialNombre.split('—')[0]);
      if (!baseTarget) return undefined;
      const baseMatches = workingAlmacen.filter((m) => normalizeName(m.producto) === baseTarget);
      if (baseMatches.length > 0) {
        return baseMatches.find((m) => (Number(m.existencia) || 0) > 0) || baseMatches[0];
      }
      return undefined;
    };

    // 2. Insertar únicamente las recetas faltantes en orden topológico (sub-recetas base primero)
    const presetRecetas = (initialJson as unknown as AppData).recetas || [];
    const targetIds = [
      'rec-1794465946161', // Masa de hojaldre con Masoliver
      'rec-1795774990278', // Crema Pastelera
      'rec-1795776944291', // Crema de Guayaba
      'rec-cono-de-hojaldre', // Cono de hojaldre
      'rec-pasteles', // Pasteles
      'rec-masarreal', // Masarreal
      'rec-senorita', // Señorita
    ];

    const knownRecetas: Receta[] = [...currentRecetas];
    const newRecetasToAdd: Receta[] = [];

    for (const presetId of targetIds) {
      const preset = presetRecetas.find((r) => r.id === presetId);
      if (!preset) continue;

      const alreadyExists = knownRecetas.some(
        (r) => r.id === preset.id || normalizeName(r.nombre) === normalizeName(preset.nombre)
      );
      if (alreadyExists) continue;

      const resolvedIngredientes = (preset.ingredientes || []).map((ing) => {
        if (ing.tipo === 'receta') {
          const subRec = knownRecetas.find(
            (r) => r.id === ing.materialId || normalizeName(r.nombre) === normalizeName(ing.materialNombre)
          );
          if (!subRec) return { ...ing };
          const subUnitCost =
            (subRec.unidadesRinde || 0) > 0
              ? subRec.costoTotal / (subRec.unidadesRinde || 1)
              : subRec.costoUnitario || 0;
          return {
            ...ing,
            materialId: subRec.id,
            materialNombre: subRec.nombre,
            costoPorcion: subUnitCost > 0 ? ing.cantidad * subUnitCost : ing.costoPorcion,
          };
        }

        const mat = findAlmacenMatch(ing.materialId, ing.materialNombre);
        if (!mat) return { ...ing };
        const matDisplayName = mat.marca ? `${mat.producto} — ${mat.marca}` : mat.producto;
        const computedCost = calculatePortionCost(
          mat.precio,
          mat.contenidoTotal || 1,
          mat.unidad,
          ing.cantidad,
          ing.unidadMedida
        );
        return {
          ...ing,
          materialId: mat.id,
          materialNombre: matDisplayName,
          costoPorcion: computedCost > 0 ? computedCost : ing.costoPorcion,
        };
      });

      const costoIngredientes = resolvedIngredientes.reduce(
        (sum, item) => sum + (Number(item.costoPorcion) || 0),
        0
      );
      const pctAdic = Number(preset.porcentajeAdicionalCostos) || 0;
      const pctBenef = Number(preset.porcentajeBeneficioEsperado) || 0;
      const rinde = Number(preset.unidadesRinde) > 0 ? Number(preset.unidadesRinde) : 1;
      const costoTotal = costoIngredientes * (1 + pctAdic / 100);
      const costoUnitario = costoTotal / rinde;
      const precioSugeridoUnitario = costoUnitario * (1 + pctBenef / 100);

      const newRec: Receta = {
        ...preset,
        ingredientes: resolvedIngredientes,
        costoIngredientes,
        unidadesRinde: rinde,
        porcentajeAdicionalCostos: pctAdic,
        porcentajeBeneficioEsperado: pctBenef,
        costoTotal,
        costoUnitario,
        precioSugeridoUnitario,
        fechaCreacion: new Date().toISOString(),
      };

      knownRecetas.push(newRec);
      newRecetasToAdd.push(newRec);
    }

    if (newRecetasToAdd.length > 0) {
      setData((prev) => {
        const existing = prev.recetas || [];
        const uniqueToAdd = newRecetasToAdd.filter(
          (nr) => !existing.some((r) => r.id === nr.id || normalizeName(r.nombre) === normalizeName(nr.nombre))
        );
        if (uniqueToAdd.length === 0) return prev;
        return {
          ...prev,
          recetas: [...existing, ...uniqueToAdd],
        };
      });

      for (const newRec of newRecetasToAdd) {
        const targetPath = `recetas/${newRec.id}`;
        if (!pendingQueueRef.current.some((op) => op.targetPaths.includes(targetPath))) {
          enqueueSyncOp({
            label: `Nueva receta: ${newRec.nombre}`,
            targetPaths: [targetPath],
            payload: { kind: 'entity_set', col: 'recetas', entity: newRec, isUpdate: false },
          });
        }
        logAuditoria(
          'Creación',
          'Recetas',
          `Receta sincronizada: ${newRec.nombre}`,
          `Ingredientes: ${newRec.ingredientes.length} | Rinde: ${newRec.unidadesRinde || 1} u.`
        );
      }

      showToast(
        'success',
        `Recetas actualizadas: se añadieron ${newRecetasToAdd.length} receta(s) faltante(s) sin duplicar las existentes.`,
        5500
      );
    }

    // 3. Verificar recetas existentes: actualizar saborizante antiguo o enlazar sub-recetas por nombre si faltara ID
    for (const existingRec of currentRecetas) {
      let changed = false;
      const patchedIngredientes = (existingRec.ingredientes || []).map((ing) => {
        if (
          (existingRec.id === 'rec-1795774990278' || normalizeName(existingRec.nombre) === 'crema pastelera') &&
          ing.materialId === 'alm-1794610181640'
        ) {
          changed = true;
          return {
            ...ing,
            materialId: 'alm-1794609990569',
            materialNombre: 'Saborizante — Tres leches',
          };
        }

        if (ing.tipo === 'receta') {
          const idExists = knownRecetas.some((r) => r.id === ing.materialId);
          if (!idExists) {
            const matchByName = knownRecetas.find(
              (r) => normalizeName(r.nombre) === normalizeName(ing.materialNombre)
            );
            if (matchByName) {
              changed = true;
              return {
                ...ing,
                materialId: matchByName.id,
                materialNombre: matchByName.nombre,
              };
            }
          }
        }
        return ing;
      });

      if (changed) {
        updateReceta(existingRec.id, { ingredientes: patchedIngredientes });
      }
    }

    try {
      localStorage.setItem(syncKey, 'done');
    } catch {
      // ignore
    }
  }, [isFirestoreReady, hasServerRecetas, hasServerAlmacen, accessStatus, currentUserRole]);

  // Auto-reconciliar email_roles y allowedEmails cuando el Administrador principal conecta con servidor
  useEffect(() => {
    if (
      accessStatus !== 'authorized' ||
      !isFirestoreReady ||
      !hasServerUsuarios ||
      !user?.email ||
      !isPrimaryAdminEmail(user.email) ||
      hasAutoReconciledUsersRef.current
    ) {
      return;
    }

    const hasPendingUserOps = pendingQueueRef.current.some((op) => op.payload.kind === 'usuario_sync');
    if (hasPendingUserOps) return;

    hasAutoReconciledUsersRef.current = true;
    reconcileAuthorizedUsersInFirestore(
      dataRef.current.usuariosAutorizados || [],
      user.email.trim().toLowerCase()
    )
      .then((res) => {
        if (res.syncedUsersCount > 0 || res.propagatedDocsCount > 0) {
          showToast(
            'success',
            `Permisos verificados en Firestore (${res.syncedUsersCount} usuario(s) sincronizado(s)).`,
            5000
          );
        }
      })
      .catch((err) => {
        console.warn('No se pudo auto-reconciliar email_roles:', err);
      });
  }, [accessStatus, isFirestoreReady, hasServerUsuarios, user]);

  // ----------------------------------------------------
  // AJUSTES: USUARIOS AUTORIZADOS (GMAIL / CUENTAS)
  // ----------------------------------------------------
  const addUsuarioAutorizado = (usr: Omit<UsuarioAutorizado, 'id' | 'fechaAgregado'>) => {
    if (user && currentUserRole !== 'Administrador') {
      showToast('error', 'Solo el rol Administrador puede autorizar nuevos usuarios.');
      return;
    }
    const newId = generateUniqueId('usr');
    const newUsr: UsuarioAutorizado = {
      ...usr,
      email: usr.email.trim().toLowerCase(),
      id: newId,
      fechaAgregado: new Date().toISOString().slice(0, 10),
    };
    const nextList = [...(dataRef.current.usuariosAutorizados || []), newUsr];
    setData((prev) => ({
      ...prev,
      usuariosAutorizados: nextList,
    }));
    enqueueSyncOp({
      label: `Autorizar usuario: ${newUsr.email}`,
      targetPaths: [`usuarios_autorizados/${newUsr.id}`],
      payload: { kind: 'usuario_sync', action: 'upsert', usuario: newUsr, nextUsuariosList: nextList },
    });

    logAuditoria(
      'Creación',
      'Usuarios',
      `Nuevo usuario autorizado: ${newUsr.email} (${newUsr.rol})`,
      `Nombre: ${newUsr.nombre || 'N/D'}`
    );
  };

  const updateUsuarioAutorizado = (id: string, patch: Partial<UsuarioAutorizado>) => {
    if (user && currentUserRole !== 'Administrador') {
      showToast('error', 'Solo el rol Administrador puede modificar roles o permisos de usuarios.');
      return;
    }
    const currentList = dataRef.current.usuariosAutorizados || [];
    const target = currentList.find((u) => u.id === id);
    if (!target) return;
    if (
      isPrimaryAdminEmail(target.email) &&
      ((patch.rol && patch.rol !== 'Administrador') || patch.activo === false)
    ) {
      showToast('error', 'No se puede degradar ni desactivar la cuenta administradora principal.');
      return;
    }
    const updatedUsr: UsuarioAutorizado = {
      ...target,
      ...patch,
      email: isPrimaryAdminEmail(target.email)
        ? target.email.trim().toLowerCase()
        : (patch.email ?? target.email).trim().toLowerCase(),
    };
    const nextList = currentList.map((u) => (u.id === id ? updatedUsr : u));
    setData((prev) => ({
      ...prev,
      usuariosAutorizados: nextList,
    }));
    enqueueSyncOp({
      label: `Actualizar usuario: ${updatedUsr.email}`,
      targetPaths: [`usuarios_autorizados/${updatedUsr.id}`],
      checkConflictPaths: [`usuarios_autorizados/${updatedUsr.id}`],
      payload: { kind: 'usuario_sync', action: 'upsert', usuario: updatedUsr, nextUsuariosList: nextList },
    });

    const diffStr = buildDiffDetails([
      ['Nombre', target.nombre || '', updatedUsr.nombre || ''],
      ['Rol', target.rol, updatedUsr.rol],
      ['Estado', target.activo ? 'Activo' : 'Inactivo', updatedUsr.activo ? 'Activo' : 'Inactivo'],
      ['Email', target.email, updatedUsr.email],
    ]);

    logAuditoria(
      target.rol !== updatedUsr.rol ? 'Cambio de Rol' : 'Modificación',
      'Usuarios',
      `Usuario modificado: ${updatedUsr.email} (${updatedUsr.rol})`,
      diffStr || `Estado: ${updatedUsr.activo ? 'Activo' : 'Inactivo'}`
    );
  };

  const deleteUsuarioAutorizado = (id: string) => {
    if (user && currentUserRole !== 'Administrador') {
      showToast('error', 'Solo el rol Administrador puede revocar usuarios.');
      return;
    }
    const currentList = dataRef.current.usuariosAutorizados || [];
    const target = currentList.find((u) => u.id === id);
    if (!target) return;
    if (isPrimaryAdminEmail(target.email)) {
      showToast('error', 'No se puede eliminar la cuenta principal de administración del sistema.');
      return;
    }
    const nextList = currentList.filter((u) => u.id !== id);
    setData((prev) => ({
      ...prev,
      usuariosAutorizados: nextList,
    }));
    enqueueSyncOp({
      label: `Revocar usuario: ${target.email}`,
      targetPaths: [`usuarios_autorizados/${target.id}`],
      checkConflictPaths: [`usuarios_autorizados/${target.id}`],
      payload: { kind: 'usuario_sync', action: 'delete', usuario: target, nextUsuariosList: nextList },
    });

    logAuditoria(
      'Eliminación',
      'Usuarios',
      `Acceso revocado para usuario: ${target.email} (${target.rol})`,
      `ID: ${target.id}`
    );
  };

  const syncUsersPermissions = async (): Promise<{ ok: boolean; message: string }> => {
    if (!user?.email) {
      return { ok: false, message: 'Debes iniciar sesión con Google para sincronizar permisos.' };
    }
    if (currentUserRole !== 'Administrador') {
      return { ok: false, message: 'Solo el rol Administrador puede sincronizar permisos.' };
    }
    setIsSyncing(true);
    try {
      if (pendingQueueRef.current.some((op) => op.payload.kind === 'usuario_sync')) {
        await flushSyncQueueInternal();
      }
      const res = await reconcileAuthorizedUsersInFirestore(
        dataRef.current.usuariosAutorizados || [],
        user.email.trim().toLowerCase()
      );
      if (res.failedPaths.length > 0) {
        const msg = `Permisos de acceso actualizados, pero ${res.failedPaths.length} documento(s) antiguos no pudieron actualizar allowedEmails.`;
        showToast('info', msg, 6000);
        return { ok: true, message: msg };
      }
      const msg =
        res.syncedUsersCount > 0 || res.propagatedDocsCount > 0
          ? `Permisos sincronizados en Firestore (${res.syncedUsersCount} rol(es) reparado(s), ${res.propagatedDocsCount} documento(s) actualizado(s)).`
          : 'Todos los usuarios autorizados y permisos ya estaban correctamente sincronizados en Firestore.';
      showToast('success', msg, 5500);
      return { ok: true, message: msg };
    } catch (err: any) {
      const msg = `Error sincronizando permisos en Firestore: ${err?.message || 'Error desconocido'}`;
      showToast('error', msg, 6500);
      return { ok: false, message: msg };
    } finally {
      setIsSyncing(false);
    }
  };

  // Exportar respaldo con metadatos de versión, fecha, origen y huella de integridad
  const exportBackup = () => {
    try {
      const sourceLabel = isFirestoreReady
        ? 'Firebase Firestore (Base Oficial)'
        : 'Caché Local Dulcería TATAO';
      const dump = buildOfficialExportEnvelope(dataRef.current, STORAGE_KEY, sourceLabel);
      recordBackupSnapshot(dataRef.current, 'Exportación manual JSON', sourceLabel);
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `respaldo-datos-tatao-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Error exportando respaldo', e);
    }
  };

  const createManualSnapshot = (): PuntoRestauracionSnapshot | null => {
    const sourceLabel = isFirestoreReady
      ? 'Punto manual (Firebase Firestore)'
      : 'Punto manual (Caché local)';
    const snap = recordBackupSnapshot(dataRef.current, 'Punto de respaldo manual', sourceLabel);
    if (snap) {
      showToast('success', 'Punto de respaldo guardado en el historial local.');
    }
    return snap;
  };

  // Pre-análisis de respaldo sin sobrescribir datos
  const analyzeBackup = (backupContent: string, fileName?: string): ImportAnalysisResult => {
    return analyzeImportDataset(backupContent, dataRef.current, fileName);
  };

  // Obtener el último punto de restauración automático previo a importación
  const getLatestSafetyBackup = (): PuntoRestauracionSnapshot | null => {
    try {
      const raw = localStorage.getItem(SAFETY_BACKUP_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as PuntoRestauracionSnapshot;
      if (!parsed || typeof parsed !== 'object' || !parsed.snapshotJson) return null;
      return parsed;
    } catch {
      return null;
    }
  };

  // Importar y aplicar respaldo tras validación estructural, respaldo automático previo, verificación posterior e informe detallado
  const importBackup = (
    backupContent: string,
    options?: { confirmed?: boolean; fileName?: string; source?: string }
  ): { ok: boolean; message: string; report?: RestorationAuditReport } => {
    try {
      if (user && currentUserRole && currentUserRole !== 'Administrador') {
        return {
          ok: false,
          message: 'Solo los usuarios con rol Administrador pueden restaurar un respaldo completo.',
        };
      }

      const previousData = dataRef.current;
      const analysis = analyzeImportDataset(backupContent, previousData, options?.fileName);
      if (!analysis.ok || !analysis.parsedData) {
        return {
          ok: false,
          message: analysis.fatalErrors[0] || 'El archivo no contiene un formato de datos válido.',
        };
      }

      const hasChangesOrRisks =
        analysis.requiresExplicitConfirmation ||
        analysis.summaryDiff.totalAgregados > 0 ||
        analysis.summaryDiff.totalModificados > 0 ||
        analysis.summaryDiff.totalOmitidos > 0;

      if ((hasChangesOrRisks || !options?.confirmed) && !options?.confirmed) {
        return {
          ok: false,
          message:
            'Debes revisar el informe de cambios (agregados, modificados y omitidos) y confirmar explícitamente antes de sustituir los datos.',
        };
      }

      const normalized = normalizeData(analysis.parsedData);
      const integrityAfterNormalize = verifyDatasetIntegrity(normalized);
      if (!integrityAfterNormalize.valid) {
        return {
          ok: false,
          message: `El respaldo falló la verificación de integridad previa a aplicar: ${integrityAfterNormalize.errors[0]}`,
        };
      }

      // 1. Generar y guardar respaldo automático previo a la restauración con distinción local/externo
      const nowIso = new Date().toISOString();
      const backupSourceType = options?.source || (options?.fileName ? 'Respaldo externo (Archivo JSON)' : 'Respaldo local / Historial');
      const previousEnvelope = buildOfficialExportEnvelope(
        previousData,
        STORAGE_KEY,
        `Respaldo Automático Pre-Restauración (${backupSourceType}) Dulcería TATAO`
      );
      const snapshotJson = JSON.stringify(previousEnvelope, null, 2);
      const safetySnapshot: PuntoRestauracionSnapshot = {
        id: generateUniqueId('rest-prev'),
        fecha: nowIso,
        motivo: `Respaldo automático previo a importar desde ${backupSourceType} ("${options?.fileName || 'datos'} ")`,
        version: previousData.meta?.datosVersion || 'Oficial',
        hashDatos: computeDatasetFingerprint(previousData),
        resumen: {
          ventas: previousData.ventas.length,
          produccion: previousData.produccion.length,
          gastos: previousData.gastos.length,
          almacen: previousData.almacen.length,
          recetas: (previousData.recetas || []).length,
          repartos: previousData.repartos.length,
        },
        snapshotJson,
      };

      let priorBackupConfirmed = false;
      try {
        localStorage.setItem(SAFETY_BACKUP_STORAGE_KEY, JSON.stringify(safetySnapshot));
        const updatedHistory = appendBackupHistorySnapshot(safetySnapshot, 5);
        backupHistoryRef.current = updatedHistory;
        setBackupHistory(updatedHistory);
        priorBackupConfirmed = true;
      } catch (e) {
        console.error('Error guardando punto de restauración automático en almacenamiento local', e);
        priorBackupConfirmed = false;
      }

      if (!priorBackupConfirmed) {
        return {
          ok: false,
          message: 'Error crítico: No se pudo confirmar la creación del respaldo previo del estado anterior en el almacenamiento local. Se aborta la restauración destructiva para prevenir pérdida de datos.',
        };
      }

      const versionTag =
        analysis.metadata.version && analysis.metadata.version !== 'Sin versión'
          ? analysis.metadata.version
          : `imp-${nowIso.slice(0, 10)}`;
      const existingHistory = Array.isArray(previousData.meta?.historialImportaciones)
        ? previousData.meta.historialImportaciones
        : [];
      const finalHash = computeDatasetFingerprint(normalized);
      const traceEntry: ImportTraceRecord = {
        id: generateUniqueId('imp'),
        fecha: nowIso,
        version: versionTag,
        origen: options?.source || analysis.metadata.source || 'Respaldo JSON',
        archivo: options?.fileName,
        hashDatos: finalHash,
        usuario: user?.email?.trim().toLowerCase() || 'local',
        resumen: {
          ventas: normalized.ventas.length,
          produccion: normalized.produccion.length,
          gastos: normalized.gastos.length,
          almacen: normalized.almacen.length,
          recetas: (normalized.recetas || []).length,
          repartos: normalized.repartos.length,
        },
        advertencias: analysis.warnings.length > 0 ? analysis.warnings.slice(0, 5) : undefined,
      };

      const tracedData: AppData = {
        ...normalized,
        meta: {
          ...normalized.meta,
          datosVersion: versionTag,
          ultimaActualizacion: nowIso,
          fuenteOficial: 'Firebase Firestore (Importación Verificada)',
          historialImportaciones: [traceEntry, ...existingHistory].slice(0, 20),
        },
      };

      // 2. Verificación posterior a la restauración sobre el dataset final construido
      const postVerification = verifyDatasetIntegrity(tracedData);
      if (!postVerification.valid) {
        return {
          ok: false,
          message: `La verificación posterior a la restauración detectó inconsistencias críticas: ${postVerification.errors[0]}. Los datos actuales NO fueron modificados.`,
        };
      }

      const totalRegistrosPost =
        tracedData.ventas.length +
        tracedData.produccion.length +
        tracedData.gastos.length +
        tracedData.almacen.length +
        tracedData.repartos.length +
        tracedData.clientes.length +
        (tracedData.facturas || []).length +
        (tracedData.recetas || []).length +
        tracedData.productos.length +
        (tracedData.justificaciones || []).length;

      const auditReport: RestorationAuditReport = {
        timestamp: nowIso,
        archivo: options?.fileName,
        versionEntrante: versionTag,
        versionAnterior: analysis.versionComparison.activaVersion,
        respaldoPrevioId: safetySnapshot.id,
        respaldoPrevioJson: snapshotJson,
        verificacionPostRestauracion: {
          valida: postVerification.valid,
          errores: postVerification.errors,
          totalRegistros: totalRegistrosPost,
          hashDatos: finalHash,
        },
        desgloseColecciones: analysis.detailedDiff,
        resumenTotales: {
          totalAgregados: analysis.summaryDiff.totalAgregados,
          totalModificados: analysis.summaryDiff.totalModificados,
          totalOmitidos: analysis.summaryDiff.totalOmitidos,
        },
      };

      setData(tracedData);
      dataRef.current = tracedData;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(tracedData));
      } catch (e) {
        console.error('Error guardando en localStorage', e);
      }

      logAuditoria(
        'Modificación',
        'Respaldos',
        `Restauración de respaldo: ${options?.fileName || versionTag}`,
        `+${auditReport.resumenTotales.totalAgregados} agregados, ~${auditReport.resumenTotales.totalModificados} modificados, -${auditReport.resumenTotales.totalOmitidos} omitidos | Respaldo previo: ${safetySnapshot.id}`
      );

      if (user?.email) {
        setIsSyncing(true);
        const userEmail = user.email.trim().toLowerCase();
        replaceAllFirestoreData(tracedData, userEmail)
          .then(() => {
            const now = new Date();
            updatePendingQueue([]);
            recordConfirmedCloudSync(now);
            setIsFirestoreReady(true);

            showToast('success', 'Respaldo verificado, importado y trazado en Firebase Firestore.');
          })
          .catch((err) => {
            console.error('Error syncing imported backup to Firestore:', err);
            setIsFirestoreReady(false);
            setSyncStatusMessage({
              type: 'error',
              text: 'Respaldo restaurado únicamente en memoria local: falló la confirmación en Firebase Firestore. Usa "Subir a Firestore" o "Revertir".',
            });
            showToast(
              'error',
              'Respaldo cargado solo en local: falló la subida a Firestore. Verifica tu conexión y pulsa "Subir a Firestore".',
              8000
            );
          })
          .finally(() => setIsSyncing(false));
      }

      return {
        ok: true,
        message: `[1. Validación: OK] [2. Respaldo previo confirmado: ${safetySnapshot.id}] [3. Importación local: OK] [4. Sincronización Firestore: ${user?.email ? 'En curso / Sincronizado' : 'Modo local'}] [5. Confirmación final: Exitosa]`,
        report: auditReport,
      };
    } catch (e) {
      console.error('Error importando respaldo', e);
      return { ok: false, message: 'Error procesando el archivo de respaldo.' };
    }
  };

  // Revertir al último respaldo automático creado antes de una restauración
  const restoreSafetyBackup = (): { ok: boolean; message: string; report?: RestorationAuditReport } => {
    const safety = getLatestSafetyBackup();
    if (!safety) {
      return {
        ok: false,
        message: 'No se encontró ningún respaldo automático previo para revertir.',
      };
    }
    return importBackup(safety.snapshotJson, {
      confirmed: true,
      fileName: `reversion-previa-${safety.fecha.slice(0, 10)}.json`,
      source: `Reversión a punto automático (${safety.id})`,
    });
  };

  const restoreSnapshotById = (
    snapshotId: string
  ): { ok: boolean; message: string; report?: RestorationAuditReport } => {
    const target = backupHistoryRef.current.find((b) => b.id === snapshotId);
    if (!target) {
      return {
        ok: false,
        message: 'No se encontró el punto de respaldo seleccionado en el historial.',
      };
    }
    return importBackup(target.snapshotJson, {
      confirmed: true,
      fileName: `respaldo-${target.fecha.slice(0, 10)}.json`,
      source: `Historial de respaldos (${target.motivo})`,
    });
  };

  // Contador global de alertas pendientes
  const pendingAlertsCount = useMemo(() => {
    const conc = calculateReconciliation(
      data.produccion,
      data.ventas,
      data.justificaciones || []
    );
    return conc.totalPendientes;
  }, [data.produccion, data.ventas, data.justificaciones]);

  // Contador global de repartos semanales pendientes de pago
  const pendingRepartosCount = useMemo(() => {
    return (data.repartos || []).filter((r) => isActiveRecord(r) && r.estado === 'Pendiente').length;
  }, [data.repartos]);

  // Contador global de recetas con algún material agotado en almacén
  const outOfStockRecetasCount = useMemo(() => {
    const recetasList = data.recetas || [];
    const almacenList = data.almacen || [];
    return recetasList.filter((rec) => getRecetaAgotados(rec, almacenList, recetasList).length > 0).length;
  }, [data.recetas, data.almacen]);

  const value = {
    data,
    currentModule,
    setCurrentModule,
    fechaDesde,
    fechaHasta,
    setDateRange,
    applyQuickPreset,
    reconciliationNote,
    saveReconciliationNote,

    accessStatus,
    accessDeniedReason,
    retryAccessCheck,
    currentUserRole,
    isFirestoreReady,

    pendingAlertsCount,
    pendingRepartosCount,
    outOfStockRecetasCount,

    justificaciones: data.justificaciones || [],
    addJustificacion,
    updateJustificacion,
    deleteJustificacion,

    addProduccion,
    updateProduccion,
    deleteProduccion,

    getNextValeNumber,
    addVenta,
    updateVenta,
    deleteVenta,

    addGasto,
    updateGasto,
    deleteGasto,

    marcarRepartoPagado,
    deshacerRepartoPagado,
    updateReglasReparto,
    updateCajaConfig,

    addAlmacenItem,
    updateAlmacenItem,
    deleteAlmacenItem,
    addMovimientoAlmacen,
    revertirMovimientoAlmacen,

    addCliente,
    updateCliente,
    deleteCliente,

    addProducto,
    updateProductoActivo,
    updatePrecioProducto,
    updateCostoUnitario,
    updateParametrosProducto,

    addReceta,
    updateReceta,
    deleteReceta,

    usuariosAutorizados: data.usuariosAutorizados || [],
    addUsuarioAutorizado,
    updateUsuarioAutorizado,
    deleteUsuarioAutorizado,
    syncUsersPermissions,

    historialAuditoria: data.historialAuditoria || [],
    logAuditoria,

    getNextFacturaNumber,
    addFactura,
    deleteFactura,

    analyzeBackup,
    importBackup,
    restoreSafetyBackup,
    getLatestSafetyBackup,
    backupHistory,
    createManualSnapshot,
    restoreSnapshotById,
    exportBackup,

    isSyncing,
    isOnline,
    lastCloudSync,
    pendingSyncOps,
    syncStatusMessage,
    setSyncStatusMessage,
    autoSyncWarning,
    isAutoSyncEnabled,
    setIsAutoSyncEnabled,
    isCloudSyncModalOpen,
    setIsCloudSyncModalOpen,
    syncWithCloud,
    retryPendingSync,
    resolveSyncConflict,
    discardPendingOperation,
    postponeAutoSync,
    dismissAutoSyncWarning,
    triggerManualAutoSyncTest,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
