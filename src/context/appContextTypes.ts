import type { MutableRefObject } from 'react';
import type {
  AlmacenItem,
  AppData,
  Cliente,
  FacturaItem,
  GastoItem,
  HistorialAuditoriaItem,
  JustificacionDiferencia,
  ModuleName,
  ProduccionLote,
  PuntoRestauracionSnapshot,
  Receta,
  RestorationAuditReport,
  UsuarioAutorizado,
  VentaVale,
} from '../types';
import type { QuickDatePreset } from '../utils/dateUtils';
import type { ImportAnalysisResult } from '../lib/dataIntegrity';
import type { UserAccessDenyReason } from '../lib/firestoreStore';
import type { PendingSyncOperation, SyncOperationPayload } from '../lib/syncQueue';

export type AccessStatus = 'loading' | 'unauthenticated' | 'authorized' | 'denied';
export type UserRole = 'Administrador' | 'Operador' | 'Lector';

export type SyncToastType = 'success' | 'error' | 'info';
export type ShowToastFn = (type: SyncToastType, text: string, ms?: number) => void;

export type LogAuditoriaFn = (
  accion: 'Acceso / Login' | 'Creación' | 'Modificación' | 'Anulación' | 'Eliminación' | 'Cambio de Rol',
  modulo: string,
  descripcion: string,
  detalles?: string
) => void;

export type EnqueueSyncOpFn = (params: {
  label: string;
  targetPaths: string[];
  checkConflictPaths?: string[];
  payload: SyncOperationPayload;
}) => void;

export interface AppContextType {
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
  logAuditoria: LogAuditoriaFn;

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
  syncStatusMessage: { type: SyncToastType; text: string } | null;
  setSyncStatusMessage: (msg: { type: SyncToastType; text: string } | null) => void;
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

export interface DataStateRefs {
  dataRef: MutableRefObject<AppData>;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
}

export function buildDiffDetails(
  changes: Array<[string, string | number | boolean | null | undefined, string | number | boolean | null | undefined]>
): string {
  const diffs: string[] = [];
  for (const [label, before, after] of changes) {
    const bStr = before === undefined || before === null || before === '' ? '—' : String(before);
    const aStr = after === undefined || after === null || after === '' ? '—' : String(after);
    if (bStr !== aStr) {
      diffs.push(`${label}: ${bStr} -> ${aStr}`);
    }
  }
  return diffs.join(' | ');
}
