import {
  AppData,
  CajaConfig,
  Cliente,
  FacturaItem,
  GastoItem,
  JustificacionDiferencia,
  MetaConfig,
  ProduccionLote,
  RepartoSemanal,
  UsuarioAutorizado,
  VentaVale,
} from '../types';
import { generateUniqueId } from './dataIntegrity';

export const PENDING_QUEUE_STORAGE_KEY = 'dulceria_tatao_pending_ops_v1';
export const LAST_CONFIRMED_SYNC_KEY = 'dulceria_tatao_last_confirmed_sync';
export const SERVER_VERSIONS_STORAGE_KEY = 'dulceria_tatao_server_versions_v1';

export type SyncOperationStatus = 'pending' | 'syncing' | 'failed' | 'conflict';

export type SyncOperationPayload =
  | {
      kind: 'produccion_save';
      lote: ProduccionLote;
      gasto: GastoItem | null;
      isUpdate: boolean;
    }
  | {
      kind: 'produccion_delete';
      loteId: string;
      linkedGastoIds: string[];
    }
  | {
      kind: 'produccion_annul';
      lote: ProduccionLote;
      gasto: GastoItem | null;
    }
  | {
      kind: 'venta_create';
      venta: VentaVale;
      nextSiguienteVale: number;
    }
  | {
      kind: 'entity_set';
      col:
        | 'repartos'
        | 'clientes'
        | 'productos'
        | 'produccion'
        | 'ventas'
        | 'gastos'
        | 'almacen'
        | 'facturas'
        | 'justificaciones'
        | 'recetas';
      entity: Record<string, any> & { id: string };
      isUpdate: boolean;
    }
  | {
      kind: 'entity_delete';
      col:
        | 'repartos'
        | 'clientes'
        | 'productos'
        | 'produccion'
        | 'ventas'
        | 'gastos'
        | 'almacen'
        | 'facturas'
        | 'justificaciones'
        | 'recetas';
      entityId: string;
    }
  | {
      kind: 'reparto_pagar';
      reparto: RepartoSemanal;
      gastos: GastoItem[];
    }
  | {
      kind: 'reparto_deshacer';
      reparto: RepartoSemanal;
      annulledGastos?: GastoItem[];
      linkedGastoIds?: string[];
    }
  | {
      kind: 'reparto_reglas';
      meta: MetaConfig;
      updatedRepartos: RepartoSemanal[];
    }
  | {
      kind: 'cliente_save_refs';
      cliente: Cliente;
      updatedVentas: VentaVale[];
      updatedFacturas: FacturaItem[];
    }
  | {
      kind: 'config_meta_save';
      meta: MetaConfig;
    }
  | {
      kind: 'config_caja_save';
      caja: CajaConfig;
    }
  | {
      kind: 'justificacion_replace';
      newJust: JustificacionDiferencia;
      replacedIds: string[];
    }
  | {
      kind: 'usuario_sync';
      action: 'upsert' | 'delete';
      usuario: UsuarioAutorizado;
      nextUsuariosList: UsuarioAutorizado[];
    };

export interface SyncConflictInfo {
  path: string;
  detectedAt: string;
  remoteUpdatedAt?: string;
  remoteUpdatedBy?: string;
  remoteDeleted?: boolean;
  remoteData?: Record<string, unknown>;
  reason: string;
}

export interface PendingSyncOperation {
  id: string;
  createdAt: string;
  updatedAt: string;
  actorEmail: string;
  label: string;
  targetPaths: string[];
  checkConflictPaths: string[];
  baseVersions: Record<string, number>;
  allowedEmailsSnapshot: string[];
  payload: SyncOperationPayload;
  status: SyncOperationStatus;
  attempts: number;
  lastAttemptAt?: string;
  lastError?: string;
  conflictInfo?: SyncConflictInfo;
}

export interface ServerDocMeta {
  updatedAtMs: number;
  updatedBy?: string;
}

export function loadPendingQueue(): PendingSyncOperation[] {
  try {
    const raw = localStorage.getItem(PENDING_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Recover interrupted "syncing" state after reload/crash back to "pending"
    return parsed.map((op) => ({
      ...op,
      status: op.status === 'syncing' ? 'pending' : op.status,
    }));
  } catch {
    return [];
  }
}

export function savePendingQueue(queue: PendingSyncOperation[]): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(PENDING_QUEUE_STORAGE_KEY, JSON.stringify(queue));
    return { ok: true };
  } catch (e: any) {
    const errorMsg = e?.message || 'Error de almacenamiento local al guardar la cola de operaciones pendientes.';
    console.error('Error persisting sync queue:', e);
    return { ok: false, error: errorMsg };
  }
}

export function loadServerVersions(): Record<string, ServerDocMeta> {
  try {
    const raw = localStorage.getItem(SERVER_VERSIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveServerVersions(versions: Record<string, ServerDocMeta>): void {
  try {
    localStorage.setItem(SERVER_VERSIONS_STORAGE_KEY, JSON.stringify(versions));
  } catch {}
}

export function createPendingOperation(params: {
  actorEmail: string;
  label: string;
  targetPaths: string[];
  checkConflictPaths?: string[];
  serverVersions: Record<string, ServerDocMeta>;
  allowedEmails: string[];
  payload: SyncOperationPayload;
}): PendingSyncOperation {
  const now = new Date().toISOString();
  const baseVersions: Record<string, number> = {};
  for (const p of params.checkConflictPaths || []) {
    if (params.serverVersions[p]?.updatedAtMs) {
      baseVersions[p] = params.serverVersions[p].updatedAtMs;
    }
  }

  return {
    id: generateUniqueId('syncop'),
    createdAt: now,
    updatedAt: now,
    actorEmail: params.actorEmail,
    label: params.label,
    targetPaths: params.targetPaths,
    checkConflictPaths: params.checkConflictPaths || [],
    baseVersions,
    allowedEmailsSnapshot: params.allowedEmails,
    payload: params.payload,
    status: 'pending',
    attempts: 0,
  };
}

/**
 * Applies all unsynced local operations on top of a remote Firestore patch so
 * incoming real-time snapshots never silently erase pending offline mutations.
 */
export function applyPendingOpsOverlay(base: AppData, queue: PendingSyncOperation[]): AppData {
  if (!queue || queue.length === 0) return base;

  let next: AppData = {
    ...base,
    meta: { ...base.meta },
    repartos: [...base.repartos],
    clientes: [...base.clientes],
    productos: [...base.productos],
    produccion: [...base.produccion],
    ventas: [...base.ventas],
    gastos: [...base.gastos],
    almacen: [...base.almacen],
    facturas: [...(base.facturas || [])],
    justificaciones: [...(base.justificaciones || [])],
    recetas: [...(base.recetas || [])],
    usuariosAutorizados: [...(base.usuariosAutorizados || [])],
  };

  const upsertById = <T extends { id: string }>(arr: T[], item: T): T[] => {
    const idx = arr.findIndex((x) => x.id === item.id);
    if (idx >= 0) {
      return arr.map((x, i) => (i === idx ? item : x));
    }
    return [item, ...arr];
  };

  for (const op of queue) {
    const p = op.payload;
    switch (p.kind) {
      case 'produccion_save':
        next.produccion = upsertById(next.produccion, p.lote);
        if (p.gasto) next.gastos = upsertById(next.gastos, p.gasto);
        break;
      case 'produccion_delete':
        next.produccion = next.produccion.filter((x) => x.id !== p.loteId);
        next.gastos = next.gastos.filter((x) => !p.linkedGastoIds.includes(x.id) && x.loteId !== p.loteId);
        break;
      case 'produccion_annul':
        next.produccion = upsertById(next.produccion, p.lote);
        if (p.gasto) next.gastos = upsertById(next.gastos, p.gasto);
        break;
      case 'venta_create':
        next.ventas = upsertById(next.ventas, p.venta);
        next.meta = {
          ...next.meta,
          siguienteVale: Math.max(next.meta.siguienteVale || 1, p.nextSiguienteVale),
        };
        break;
      case 'entity_set':
        (next as any)[p.col] = upsertById((next as any)[p.col] || [], p.entity);
        break;
      case 'entity_delete':
        (next as any)[p.col] = ((next as any)[p.col] || []).filter((x: any) => x.id !== p.entityId);
        break;
      case 'reparto_pagar':
        next.repartos = upsertById(next.repartos, p.reparto);
        for (const g of p.gastos) {
          next.gastos = upsertById(next.gastos, g);
        }
        break;
      case 'reparto_deshacer':
        next.repartos = upsertById(next.repartos, p.reparto);
        if (Array.isArray(p.annulledGastos) && p.annulledGastos.length > 0) {
          for (const g of p.annulledGastos) {
            next.gastos = upsertById(next.gastos, g);
          }
        } else if (Array.isArray(p.linkedGastoIds)) {
          next.gastos = next.gastos.filter((x) => !p.linkedGastoIds!.includes(x.id) && x.repartoId !== p.reparto.id);
        }
        break;
      case 'reparto_reglas':
        next.meta = p.meta;
        for (const r of p.updatedRepartos) {
          next.repartos = upsertById(next.repartos, r);
        }
        break;
      case 'cliente_save_refs':
        next.clientes = upsertById(next.clientes, p.cliente);
        for (const v of p.updatedVentas) next.ventas = upsertById(next.ventas, v);
        for (const f of p.updatedFacturas) next.facturas = upsertById(next.facturas || [], f);
        break;
      case 'config_meta_save':
        next.meta = p.meta;
        break;
      case 'config_caja_save':
        next.caja = p.caja;
        break;
      case 'justificacion_replace':
        next.justificaciones = [
          p.newJust,
          ...(next.justificaciones || []).filter((j) => !p.replacedIds.includes(j.id)),
        ];
        break;
      case 'usuario_sync':
        next.usuariosAutorizados = p.nextUsuariosList;
        break;
    }
  }

  return next;
}

export function isTransientNetworkError(error: unknown): boolean {
  const code = String((error as { code?: string })?.code || '').toLowerCase();
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'aborted' ||
    msg.includes('client is offline') ||
    msg.includes('could not reach') ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('timeout') ||
    msg.includes('failed to fetch') ||
    (typeof navigator !== 'undefined' && navigator.onLine === false)
  );
}

function summarizeRecord(col: string, rec: Record<string, any> | undefined | null): string {
  if (!rec || typeof rec !== 'object') return 'Sin detalles disponibles';
  switch (col) {
    case 'produccion':
      return `${rec.producto || 'Producto'} • ${rec.fecha || '—'} • Cant: ${rec.cantidad ?? 0}, Merma: ${rec.merma ?? 0}${rec.estadoRegistro === 'Anulado' ? ' (Anulado)' : ''}`;
    case 'ventas':
      return `Vale #${rec.vale || '—'} • ${rec.cliente || 'Cliente'} • ${rec.fecha || '—'} • Total: ${rec.importeTotal ?? 0}${rec.estadoRegistro === 'Anulado' ? ' (Anulado)' : ''}`;
    case 'gastos':
      return `${rec.concepto || 'Gasto'} • ${rec.fecha || '—'} • Importe: ${rec.importe ?? 0} (${rec.formaPago || 'Efectivo'})${rec.estadoRegistro === 'Anulado' ? ' (Anulado)' : ''}`;
    case 'repartos':
      return `Semana ${rec.desde || '—'} a ${rec.hasta || '—'} • Estado: ${rec.estado || 'Pendiente'} • Ganancia: ${rec.ganancia ?? 0}`;
    case 'almacen':
      return `${rec.producto || 'Material'} • Existencia: ${rec.existencia ?? 0} ${rec.unidad || ''} • Precio: ${rec.precio ?? 0}`;
    case 'productos':
      return `${rec.nombre || 'Producto'} • Precio vigente: ${rec.precioVigente ?? 0}`;
    case 'clientes':
      return `${rec.nombre || 'Cliente'} • Tel: ${rec.telefono || '—'}`;
    case 'recetas':
      return `${rec.nombre || 'Receta'} • Costo total: ${rec.costoTotal ?? 0}`;
    case 'facturas':
      return `Factura ${rec.numero || '—'} • ${rec.cliente || '—'} • Total: ${rec.importeTotal ?? 0}`;
    case 'justificaciones':
      return `${rec.fecha || '—'} • ${String(rec.nota || '').slice(0, 60)}`;
    case 'config':
      if (rec.saldoInicial !== undefined) {
        return `Saldo inicial: ${rec.saldoInicial} • Fecha inicio: ${rec.fechaInicio || '—'}`;
      }
      return `Siguiente vale: ${rec.siguienteVale ?? '—'} • Fondo: ${Math.round((rec.reparto?.fondoPct ?? 0.3) * 100)}%`;
    default:
      return JSON.stringify(rec).slice(0, 90);
  }
}

export function describeSyncConflictVersions(op: PendingSyncOperation): {
  path: string;
  localSummary: string;
  remoteSummary: string;
} {
  const path = op.conflictInfo?.path || op.checkConflictPaths[0] || op.targetPaths[0] || '';
  const col = path.split('/')[0] || '';
  const p = op.payload;

  let localRecord: Record<string, any> | null = null;
  switch (p.kind) {
    case 'produccion_save':
    case 'produccion_annul':
      localRecord = col === 'gastos' ? p.gasto : p.lote;
      break;
    case 'produccion_delete':
      localRecord = { producto: op.label, estadoRegistro: 'Eliminado localmente' };
      break;
    case 'venta_create':
      localRecord = p.venta;
      break;
    case 'entity_set':
      localRecord = p.entity;
      break;
    case 'entity_delete':
      localRecord = { id: p.entityId, estadoRegistro: 'Eliminado localmente' };
      break;
    case 'reparto_pagar':
      localRecord = col === 'gastos' ? p.gastos?.[0] || null : p.reparto;
      break;
    case 'reparto_deshacer':
      localRecord = col === 'gastos' ? p.annulledGastos?.[0] || null : p.reparto;
      break;
    case 'reparto_reglas':
    case 'config_meta_save':
      localRecord = p.meta;
      break;
    case 'config_caja_save':
      localRecord = p.caja;
      break;
    case 'cliente_save_refs':
      localRecord = p.cliente;
      break;
    case 'justificacion_replace':
      localRecord = p.newJust;
      break;
    case 'usuario_sync':
      localRecord = p.usuario;
      break;
  }

  const localSummary =
    p.kind === 'entity_delete' || p.kind === 'produccion_delete'
      ? `Eliminación local: ${op.label}`
      : summarizeRecord(col, localRecord);

  const remoteSummary = op.conflictInfo?.remoteDeleted
    ? 'Registro eliminado en Firestore por otro dispositivo.'
    : summarizeRecord(col, op.conflictInfo?.remoteData || null);

  return { path, localSummary, remoteSummary };
}
