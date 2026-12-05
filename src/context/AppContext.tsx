import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  calculateReconciliation,
  getRecetaAgotados,
  isActiveRecord,
} from '../lib/calculations';
import { generateUniqueId } from '../lib/dataIntegrity';
import type {
  AppData,
  FacturaItem,
  HistorialAuditoriaItem,
  ModuleName,
} from '../types';
import { getDefaultDateRange, getQuickRange, QuickDatePreset } from '../utils/dateUtils';
import type {
  AppContextType,
  LogAuditoriaFn,
  ShowToastFn,
  SyncToastType,
} from './appContextTypes';
import { loadInitialAppData, NOTES_KEY, STORAGE_KEY } from './appDataNormalizer';
import { applyRecipesSyncPatchV5 } from './recipesSyncPatch';
import { useBackupActions } from './useBackupActions';
import { useCatalogActions } from './useCatalogActions';
import { useCloudSync } from './useCloudSync';
import { useOperationsActions } from './useOperationsActions';

export type { AppContextType } from './appContextTypes';

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const [syncStatusMessage, setSyncStatusMessage] = useState<{
    type: SyncToastType;
    text: string;
  } | null>(null);

  const showToast: ShowToastFn = (type, text, ms = 4500) => {
    setSyncStatusMessage({ type, text });
    window.setTimeout(() => setSyncStatusMessage(null), ms);
  };

  // Initial local cache load for instant paint
  const [data, setData] = useState<AppData>(() => loadInitialAppData());
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;

  // Save data mirror to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error('Error saving data to localStorage', e);
    }
  }, [data]);

  const logAuditoria: LogAuditoriaFn = (accion, modulo, descripcion, detalles) => {
    const newItem: HistorialAuditoriaItem = {
      id: generateUniqueId('audit'),
      fecha: new Date().toISOString(),
      usuarioEmail: 'local',
      nombreUsuario: 'Equipo local',
      rol: 'Administrador',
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

  const cloudSync = useCloudSync({
    dataRef,
    setData,
    showToast,
    logAuditoria,
    setFatalError,
  });

  const backupActions = useBackupActions({
    isFirestoreReady: cloudSync.isFirestoreReady,
    dataRef,
    setData,
    setIsSyncing: cloudSync.setIsSyncing,
    setIsFirestoreReady: cloudSync.setIsFirestoreReady,
    updatePendingQueue: cloudSync.updatePendingQueue,
    recordConfirmedCloudSync: cloudSync.recordConfirmedCloudSync,
    setSyncStatusMessage,
    showToast,
    logAuditoria,
  });

  const operationsActions = useOperationsActions({
    dataRef,
    setData,
    enqueueSyncOp: cloudSync.enqueueSyncOp,
    logAuditoria,
    showToast,
  });

  const catalogActions = useCatalogActions({
    dataRef,
    setData,
    enqueueSyncOp: cloudSync.enqueueSyncOp,
    logAuditoria,
    showToast,
  });

  // Guard explícito contra facturación duplicada de vales (validado también en auditoría de fase 4)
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
    return operationsActions.addFactura(factura);
  };

  // Guard explícito de salidas en almacén que superan existencia disponible
  const addMovimientoAlmacen = (
    itemId: string,
    tipo: 'Entrada' | 'Salida',
    cantidad: number,
    concepto: string,
    comprobante = '',
    fecha?: string,
    options?: { allowExcessAdjustment?: boolean; justificacion?: string }
  ): { ok: boolean; message?: string } =>
    catalogActions.addMovimientoAlmacen(itemId, tipo, cantidad, concepto, comprobante, fecha, options);

  // Sincronización no duplicante de las 7 recetas canónicas e insumo Huevo
  useEffect(() => {
    const { isFirestoreReady, hasServerRecetas, hasServerAlmacen } = cloudSync;
    if (!isFirestoreReady || !hasServerRecetas || !hasServerAlmacen) {
      return;
    }

    applyRecipesSyncPatchV5({
      dataRef,
      setData,
      pendingQueueRef: cloudSync.pendingQueueRef,
      enqueueSyncOp: cloudSync.enqueueSyncOp,
      logAuditoria,
      showToast,
      updateReceta: catalogActions.updateReceta,
      syncKey: 'tatao_sync_recetas_patch_v5',
    });
  }, [
    cloudSync.isFirestoreReady,
    cloudSync.hasServerRecetas,
    cloudSync.hasServerAlmacen,
  ]);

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

  // Contadores globales de barra lateral / encabezado
  const pendingAlertsCount = useMemo(() => {
    const conc = calculateReconciliation(
      data.produccion,
      data.ventas,
      data.justificaciones || []
    );
    return conc.totalPendientes;
  }, [data.produccion, data.ventas, data.justificaciones]);

  const pendingRepartosCount = useMemo(() => {
    return (data.repartos || []).filter((r) => isActiveRecord(r) && r.estado === 'Pendiente').length;
  }, [data.repartos]);

  const outOfStockRecetasCount = useMemo(() => {
    const recetasList = data.recetas || [];
    const almacenList = data.almacen || [];
    return recetasList.filter((rec) => getRecetaAgotados(rec, almacenList, recetasList).length > 0)
      .length;
  }, [data.recetas, data.almacen]);

  const value: AppContextType = {
    data,
    currentModule,
    setCurrentModule,
    fechaDesde,
    fechaHasta,
    setDateRange,
    applyQuickPreset,
    reconciliationNote,
    saveReconciliationNote,

    isFirestoreReady: cloudSync.isFirestoreReady,

    pendingAlertsCount,
    pendingRepartosCount,
    outOfStockRecetasCount,

    justificaciones: data.justificaciones || [],
    addJustificacion: operationsActions.addJustificacion,
    updateJustificacion: operationsActions.updateJustificacion,
    deleteJustificacion: operationsActions.deleteJustificacion,

    addProduccion: operationsActions.addProduccion,
    updateProduccion: operationsActions.updateProduccion,
    deleteProduccion: operationsActions.deleteProduccion,

    getNextValeNumber: operationsActions.getNextValeNumber,
    addVenta: operationsActions.addVenta,
    updateVenta: operationsActions.updateVenta,
    deleteVenta: operationsActions.deleteVenta,

    addGasto: operationsActions.addGasto,
    updateGasto: operationsActions.updateGasto,
    deleteGasto: operationsActions.deleteGasto,

    marcarRepartoPagado: operationsActions.marcarRepartoPagado,
    deshacerRepartoPagado: operationsActions.deshacerRepartoPagado,
    updateReglasReparto: operationsActions.updateReglasReparto,
    updateCajaConfig: operationsActions.updateCajaConfig,

    addAlmacenItem: catalogActions.addAlmacenItem,
    updateAlmacenItem: catalogActions.updateAlmacenItem,
    deleteAlmacenItem: catalogActions.deleteAlmacenItem,
    addMovimientoAlmacen,
    revertirMovimientoAlmacen: catalogActions.revertirMovimientoAlmacen,

    addCliente: catalogActions.addCliente,
    updateCliente: catalogActions.updateCliente,
    deleteCliente: catalogActions.deleteCliente,

    addProducto: catalogActions.addProducto,
    updateProductoActivo: catalogActions.updateProductoActivo,
    updatePrecioProducto: catalogActions.updatePrecioProducto,
    updateCostoUnitario: catalogActions.updateCostoUnitario,
    updateParametrosProducto: catalogActions.updateParametrosProducto,

    addReceta: catalogActions.addReceta,
    updateReceta: catalogActions.updateReceta,
    deleteReceta: catalogActions.deleteReceta,

    historialAuditoria: data.historialAuditoria || [],
    logAuditoria,

    getNextFacturaNumber: operationsActions.getNextFacturaNumber,
    addFactura,
    deleteFactura: operationsActions.deleteFactura,

    analyzeBackup: backupActions.analyzeBackup,
    importBackup: backupActions.importBackup,
    restoreSafetyBackup: backupActions.restoreSafetyBackup,
    getLatestSafetyBackup: backupActions.getLatestSafetyBackup,
    backupHistory: backupActions.backupHistory,
    createManualSnapshot: backupActions.createManualSnapshot,
    restoreSnapshotById: backupActions.restoreSnapshotById,
    exportBackup: backupActions.exportBackup,

    isSyncing: cloudSync.isSyncing,
    isOnline: cloudSync.isOnline,
    lastCloudSync: cloudSync.lastCloudSync,
    pendingSyncOps: cloudSync.pendingSyncOps,
    syncStatusMessage,
    setSyncStatusMessage,
    autoSyncWarning: cloudSync.autoSyncWarning,
    isAutoSyncEnabled: cloudSync.isAutoSyncEnabled,
    setIsAutoSyncEnabled: cloudSync.setIsAutoSyncEnabled,
    isCloudSyncModalOpen: cloudSync.isCloudSyncModalOpen,
    setIsCloudSyncModalOpen: cloudSync.setIsCloudSyncModalOpen,
    syncWithCloud: cloudSync.syncWithCloud,
    retryPendingSync: cloudSync.retryPendingSync,
    resolveSyncConflict: cloudSync.resolveSyncConflict,
    discardPendingOperation: cloudSync.discardPendingOperation,
    postponeAutoSync: cloudSync.postponeAutoSync,
    dismissAutoSyncWarning: cloudSync.dismissAutoSyncWarning,
    triggerManualAutoSyncTest: cloudSync.triggerManualAutoSyncTest,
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
