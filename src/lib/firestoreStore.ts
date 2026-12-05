import {
  collection,
  doc,
  FieldValue,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  runTransaction,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateUniqueId, repairDatasetIntegrity, verifyDatasetIntegrity } from './dataIntegrity';
import {
  PendingSyncOperation,
  ServerDocMeta,
  SyncConflictInfo,
} from './syncQueue';
import {
  AppData,
  AlmacenItem,
  CajaConfig,
  Cliente,
  FacturaItem,
  FinancialAuditMetadata,
  GastoItem,
  JustificacionDiferencia,
  MetaConfig,
  ProduccionLote,
  Producto,
  Receta,
  RepartoSemanal,
  VentaVale,
} from '../types';

export const WORKSPACE_COLLECTIONS = [
  'repartos',
  'clientes',
  'productos',
  'produccion',
  'ventas',
  'gastos',
  'almacen',
  'facturas',
  'justificaciones',
  'recetas',
] as const;

export type WorkspaceCollectionName = (typeof WORKSPACE_COLLECTIONS)[number];

export function sanitizeDocId(id: string): string {
  const cleaned = String(id || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || generateUniqueId('doc');
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const raw = typeof val === 'string' ? val : val == null ? '' : String(val);
  const resolved = raw.trim() === '' && fallback !== '' ? fallback : raw;
  return resolved.slice(0, maxLen);
}

function clampOptStr(val: unknown, maxLen: number): string | undefined {
  if (val === undefined || val === null) return undefined;
  const s = String(val).slice(0, maxLen);
  return s;
}

function clampNonNegNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return n;
}

function clampNum(val: unknown, fallback = 0): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  if (value instanceof FieldValue) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function stripUndefined<T>(value: T): T {
  if (value instanceof FieldValue) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

// Payload sanitizers synced with firebase-blueprint.json & firestore.rules
function toMetaDoc(meta: MetaConfig, updatedBy = 'local') {
  return stripUndefined({
    siguienteVale: Math.max(1, clampNum(meta.siguienteVale, 1)),
    periodo: {
      desde: clampStr(meta.periodo?.desde, 20, '2026-09-21'),
      hasta: clampStr(meta.periodo?.hasta, 20, '2026-11-03'),
    },
    pagoPorDulceTrabajador: meta.pagoPorDulceTrabajador || {},
    gananciaPorUnidad: Array.isArray(meta.gananciaPorUnidad)
      ? meta.gananciaPorUnidad.slice(0, 200)
      : [],
    reparto: {
      fondoPct: clampNum(meta.reparto?.fondoPct, 0.3),
      administradorPct: clampNum(meta.reparto?.administradorPct, 0.2),
      duenos: Array.isArray(meta.reparto?.duenos)
        ? meta.reparto.duenos.slice(0, 10).map((d) => clampStr(d, 80))
        : ['Tatao', 'Carlos'],
    },
    datosVersion: clampOptStr(meta.datosVersion, 40),
    ultimaActualizacion: clampOptStr(meta.ultimaActualizacion, 40),
    fuenteOficial: clampOptStr(meta.fuenteOficial, 120),
    historialImportaciones: Array.isArray(meta.historialImportaciones)
      ? meta.historialImportaciones.slice(0, 20)
      : undefined,
    updatedBy: clampOptStr(updatedBy, 150),
    updatedAt: serverTimestamp(),
  });
}

function toCajaDoc(caja: CajaConfig, updatedBy = 'local') {
  return stripUndefined({
    saldoInicial: clampNum(caja.saldoInicial, 0),
    fechaInicio: clampStr(caja.fechaInicio, 20, '2026-09-21'),
    updatedBy: clampOptStr(updatedBy, 150),
    updatedAt: serverTimestamp(),
  });
}

function auditFieldsFrom(entity: FinancialAuditMetadata) {
  return {
    fechaRegistro: clampOptStr(entity.fechaRegistro, 40),
    usuarioResponsable: clampOptStr(entity.usuarioResponsable, 150),
    tipoOperacion: clampOptStr(entity.tipoOperacion, 40),
    referenciaDocumental: clampOptStr(entity.referenciaDocumental, 120),
    estadoRegistro:
      entity.estadoRegistro === 'Anulado'
        ? ('Anulado' as const)
        : entity.estadoRegistro === 'Activo'
        ? ('Activo' as const)
        : undefined,
    origenTipo: clampOptStr(entity.origenTipo, 30),
    origenId: clampOptStr(entity.origenId, 128),
    modificadoPor: clampOptStr(entity.modificadoPor, 150),
    fechaModificacion: clampOptStr(entity.fechaModificacion, 40),
    anuladoPor: clampOptStr(entity.anuladoPor, 150),
    fechaAnulacion: clampOptStr(entity.fechaAnulacion, 40),
    motivoAnulacion: clampOptStr(entity.motivoAnulacion, 300),
  };
}

function toRepartoDoc(r: RepartoSemanal) {
  const id = sanitizeDocId(r.id);
  return stripUndefined({
    id,
    desde: clampStr(r.desde, 20),
    hasta: clampStr(r.hasta, 20),
    ganancia: clampNum(r.ganancia, 0),
    administrador: clampNum(r.administrador, 0),
    tatao: clampNum(r.tatao, 0),
    carlos: clampNum(r.carlos, 0),
    fechaPago: r.fechaPago ? clampStr(r.fechaPago, 20) : null,
    estado: r.estado === 'Pagado' ? 'Pagado' : 'Pendiente',
    formaPago: clampOptStr(r.formaPago, 30),
    ...auditFieldsFrom(r),
    updatedAt: serverTimestamp(),
  });
}

function toClienteDoc(c: Cliente) {
  const id = sanitizeDocId(c.id);
  return stripUndefined({
    id,
    nombre: clampStr(c.nombre, 150, 'Cliente'),
    telefono: clampStr(c.telefono, 50, ''),
    email: clampOptStr(c.email, 150),
    ci: clampOptStr(c.ci, 50),
    direccion: clampOptStr(c.direccion, 300),
    updatedAt: serverTimestamp(),
  });
}

function toProductoDoc(p: Producto) {
  const id = sanitizeDocId(p.id);
  return stripUndefined({
    id,
    nombre: clampStr(p.nombre, 120, 'Producto'),
    costoUnitario: p.costoUnitario === null || p.costoUnitario === undefined ? null : clampNum(p.costoUnitario, 0),
    precioVigente: clampNonNegNum(p.precioVigente, 0),
    historicoPrecios: Array.isArray(p.historicoPrecios) ? p.historicoPrecios.slice(0, 100) : [],
    activo: p.activo !== false,
    updatedAt: serverTimestamp(),
  });
}

function toProduccionDoc(l: ProduccionLote) {
  const id = sanitizeDocId(l.id);
  return stripUndefined({
    id,
    fecha: clampStr(l.fecha, 20),
    producto: clampStr(l.producto, 120, 'Producto'),
    cantidad: clampNonNegNum(l.cantidad, 0),
    merma: clampNonNegNum(l.merma, 0),
    costo: clampNonNegNum(l.costo, 0),
    formaPago: clampOptStr(l.formaPago, 30),
    ...auditFieldsFrom(l),
    updatedAt: serverTimestamp(),
  });
}

function toVentaDoc(v: VentaVale) {
  const id = sanitizeDocId(v.id);
  const lineas =
    Array.isArray(v.lineas) && v.lineas.length > 0
      ? v.lineas.slice(0, 50)
      : [{ producto: 'Otros', cantidad: 0, importe: 0 }];
  return stripUndefined({
    id,
    vale: clampStr(v.vale, 40, '0'),
    fecha: clampStr(v.fecha, 20),
    cliente: clampStr(v.cliente, 150, 'Otros'),
    lineas,
    importeTotal: clampNonNegNum(v.importeTotal, 0),
    formaPago: v.formaPago === 'Transferencia' ? 'Transferencia' : 'Efectivo',
    nota: clampOptStr(v.nota, 500),
    ...auditFieldsFrom(v),
    updatedAt: serverTimestamp(),
  });
}

function toGastoDoc(g: GastoItem) {
  const id = sanitizeDocId(g.id);
  return stripUndefined({
    id,
    fecha: clampStr(g.fecha, 20),
    categoria: clampStr(g.categoria, 50, 'Otros'),
    concepto: clampStr(g.concepto, 250, ''),
    importe: clampNonNegNum(g.importe, 0),
    formaPago: g.formaPago === 'Banco/Transferencia' ? 'Banco/Transferencia' : 'Efectivo',
    tipoSalario: clampOptStr(g.tipoSalario, 30),
    loteId: g.loteId ? sanitizeDocId(g.loteId) : undefined,
    repartoId: g.repartoId ? sanitizeDocId(g.repartoId) : undefined,
    generadoPor: clampOptStr(g.generadoPor, 30),
    ...auditFieldsFrom(g),
    updatedAt: serverTimestamp(),
  });
}

function toAlmacenDoc(a: AlmacenItem) {
  const id = sanitizeDocId(a.id);
  return stripUndefined({
    id,
    codigo: clampStr(a.codigo, 40),
    producto: clampStr(a.producto, 150, 'Material'),
    marca: clampOptStr(a.marca, 120),
    presentacion: clampOptStr(a.presentacion, 120),
    unidad: clampStr(a.unidad, 40, 'Kg'),
    existencia: clampNonNegNum(a.existencia, 0),
    precio: clampNonNegNum(a.precio, 0),
    contenidoTotal: a.contenidoTotal !== undefined ? clampNonNegNum(a.contenidoTotal, 1) : undefined,
    fechaConteo: clampStr(a.fechaConteo, 20),
    stockMinimo: a.stockMinimo !== undefined ? clampNonNegNum(a.stockMinimo, 0) : undefined,
    movimientos: Array.isArray(a.movimientos) ? a.movimientos.slice(0, 500) : [],
    updatedAt: serverTimestamp(),
  });
}

function toFacturaDoc(f: FacturaItem) {
  const id = sanitizeDocId(f.id);
  return stripUndefined({
    id,
    numero: clampStr(f.numero, 40),
    cliente: clampStr(f.cliente, 150),
    telefono: clampStr(f.telefono, 50),
    ci: clampStr(f.ci, 50),
    direccion: clampStr(f.direccion, 300),
    fecha: clampStr(f.fecha, 20),
    periodoVales: clampStr(f.periodoVales, 80),
    valesIncluidos: Array.isArray(f.valesIncluidos)
      ? f.valesIncluidos.slice(0, 200).map((idStr) => sanitizeDocId(idStr))
      : [],
    valesDetalle: Array.isArray(f.valesDetalle) ? f.valesDetalle.slice(0, 200) : [],
    productosConsolidados: Array.isArray(f.productosConsolidados)
      ? f.productosConsolidados.slice(0, 200)
      : [],
    importeTotal: clampNonNegNum(f.importeTotal, 0),
    formaPago: clampOptStr(f.formaPago, 30),
    observaciones: clampOptStr(f.observaciones, 500),
    ...auditFieldsFrom(f),
    updatedAt: serverTimestamp(),
  });
}

function toJustificacionDoc(j: JustificacionDiferencia) {
  const id = sanitizeDocId(j.id);
  return stripUndefined({
    id,
    fecha: clampStr(j.fecha, 20),
    producto: clampOptStr(j.producto, 120),
    nota: clampStr(j.nota, 1000),
    fechaRegistro: clampStr(j.fechaRegistro, 40),
    updatedAt: serverTimestamp(),
  });
}

function toRecetaDoc(r: Receta) {
  const id = sanitizeDocId(r.id);
  return stripUndefined({
    id,
    nombre: clampStr(r.nombre, 150, 'Receta'),
    ingredientes: Array.isArray(r.ingredientes) ? r.ingredientes.slice(0, 100) : [],
    costoIngredientes: r.costoIngredientes !== undefined ? clampNonNegNum(r.costoIngredientes, 0) : undefined,
    unidadesRinde: r.unidadesRinde !== undefined ? clampNonNegNum(r.unidadesRinde, 1) : undefined,
    porcentajeAdicionalCostos:
      r.porcentajeAdicionalCostos !== undefined
        ? clampNonNegNum(r.porcentajeAdicionalCostos, 0)
        : undefined,
    porcentajeBeneficioEsperado:
      r.porcentajeBeneficioEsperado !== undefined
        ? clampNonNegNum(r.porcentajeBeneficioEsperado, 0)
        : undefined,
    costoTotal: clampNonNegNum(r.costoTotal, 0),
    costoUnitario: r.costoUnitario !== undefined ? clampNonNegNum(r.costoUnitario, 0) : undefined,
    precioSugeridoUnitario:
      r.precioSugeridoUnitario !== undefined
        ? clampNonNegNum(r.precioSugeridoUnitario, 0)
        : undefined,
    fechaCreacion: clampOptStr(r.fechaCreacion, 40),
    observaciones: clampOptStr(r.observaciones, 1000),
    notas: clampOptStr(r.notas, 1000),
    updatedAt: serverTimestamp(),
  });
}

function stripMetaFields<T>(raw: Record<string, unknown>): T {
  const copy = { ...raw };
  delete copy.allowedEmails;
  delete copy.updatedAt;
  delete copy.updatedBy;
  return copy as T;
}

interface BatchWriteOp {
  type: 'set' | 'update' | 'delete';
  col: string;
  id: string;
  data?: Record<string, unknown>;
}

function assertNoDuplicateWriteOps(ops: BatchWriteOp[]): BatchWriteOp[] {
  const seen = new Set<string>();
  for (const op of ops) {
    const key = `${op.col}/${op.id}`;
    if (seen.has(key)) {
      throw new Error(`Operación duplicada detectada antes de migrar a Firestore: ${key}`);
    }
    seen.add(key);
  }
  return ops;
}

async function commitInChunks(ops: BatchWriteOp[]) {
  const uniqueOps = assertNoDuplicateWriteOps(ops);
  const CHUNK_SIZE = 150;
  for (let i = 0; i < uniqueOps.length; i += CHUNK_SIZE) {
    const chunk = uniqueOps.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = doc(db, op.col, op.id);
      if (op.type === 'set' && op.data) {
        batch.set(ref, op.data);
      } else if (op.type === 'update' && op.data) {
        batch.update(ref, op.data);
      } else if (op.type === 'delete') {
        batch.delete(ref);
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      const firstPath = chunk[0] ? `${chunk[0].col}/${chunk[0].id}` : 'batch';
      handleFirestoreError(error, OperationType.WRITE, firstPath);
    }
  }
}

function buildSeedOps(appData: AppData, updatedBy = 'local'): BatchWriteOp[] {
  const ops: BatchWriteOp[] = [];

  ops.push({
    type: 'set',
    col: 'config',
    id: 'caja',
    data: toCajaDoc(appData.caja, updatedBy),
  });

  for (const r of appData.repartos || []) {
    const d = toRepartoDoc(r);
    ops.push({ type: 'set', col: 'repartos', id: d.id, data: d });
  }
  for (const c of appData.clientes || []) {
    const d = toClienteDoc(c);
    ops.push({ type: 'set', col: 'clientes', id: d.id, data: d });
  }
  for (const p of appData.productos || []) {
    const d = toProductoDoc(p);
    ops.push({ type: 'set', col: 'productos', id: d.id, data: d });
  }
  for (const l of appData.produccion || []) {
    const d = toProduccionDoc(l);
    ops.push({ type: 'set', col: 'produccion', id: d.id, data: d });
  }
  for (const v of appData.ventas || []) {
    const d = toVentaDoc(v);
    ops.push({ type: 'set', col: 'ventas', id: d.id, data: d });
  }
  for (const g of appData.gastos || []) {
    const d = toGastoDoc(g);
    ops.push({ type: 'set', col: 'gastos', id: d.id, data: d });
  }
  for (const a of appData.almacen || []) {
    const d = toAlmacenDoc(a);
    ops.push({ type: 'set', col: 'almacen', id: d.id, data: d });
  }
  for (const f of (appData.facturas || []).filter((x) => !x.id?.startsWith('fac-vale-'))) {
    const d = toFacturaDoc(f);
    ops.push({ type: 'set', col: 'facturas', id: d.id, data: d });
  }
  for (const j of appData.justificaciones || []) {
    const d = toJustificacionDoc(j);
    ops.push({ type: 'set', col: 'justificaciones', id: d.id, data: d });
  }
  for (const rec of appData.recetas || []) {
    const d = toRecetaDoc(rec);
    ops.push({ type: 'set', col: 'recetas', id: d.id, data: d });
  }

  // Write config/meta LAST so incomplete seed attempts never mark the DB as seeded
  ops.push({
    type: 'set',
    col: 'config',
    id: 'meta',
    data: toMetaDoc(appData.meta, updatedBy),
  });

  return ops;
}

function isOfflineError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('could not reach')
  );
}

export async function seedFirestoreIfNeeded(
  getInitialDataset: () => Promise<AppData>,
  updatedBy = 'local'
): Promise<{ seeded: boolean; offline?: boolean }> {
  try {
    const metaSnap = await getDocFromServer(doc(db, 'config', 'meta'));
    if (metaSnap.exists()) {
      return { seeded: false };
    }
  } catch (error) {
    if (isOfflineError(error)) {
      return { seeded: false, offline: true };
    }
    handleFirestoreError(error, OperationType.GET, 'config/meta');
  }

  const rawDataset = await getInitialDataset();
  const { data: repairedDataset } = repairDatasetIntegrity(rawDataset);
  const verification = verifyDatasetIntegrity(repairedDataset);
  if (!verification.valid) {
    throw new Error(`Verificación previa a migración Firestore falló: ${verification.errors.slice(0, 3).join(' ')}`);
  }
  const ops = buildSeedOps(repairedDataset, updatedBy);
  await commitInChunks(ops);
  return { seeded: true };
}

export async function replaceAllFirestoreData(
  appData: AppData,
  updatedBy = 'local'
): Promise<void> {
  const { data: repairedDataset } = repairDatasetIntegrity(appData);
  const verification = verifyDatasetIntegrity(repairedDataset);
  if (!verification.valid) {
    throw new Error(`Verificación previa a sincronización Firestore falló: ${verification.errors.slice(0, 3).join(' ')}`);
  }

  const ops = buildSeedOps(repairedDataset, updatedBy);
  const newIdsByCol = new Map<string, Set<string>>();
  for (const op of ops) {
    if (!newIdsByCol.has(op.col)) newIdsByCol.set(op.col, new Set());
    newIdsByCol.get(op.col)!.add(op.id);
  }

  const deleteOps: BatchWriteOp[] = [];
  for (const colName of WORKSPACE_COLLECTIONS) {
    try {
      const snap = await getDocsFromServer(collection(db, colName));
      const keepIds = newIdsByCol.get(colName) || new Set();
      snap.forEach((d) => {
        if (!keepIds.has(d.id)) {
          deleteOps.push({ type: 'delete', col: colName, id: d.id });
        }
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  }

  await commitInChunks([...ops, ...deleteOps]);
}

function extractServerMeta(raw: Record<string, unknown> | undefined): ServerDocMeta | null {
  if (!raw) return null;
  const ts = raw.updatedAt as { toMillis?: () => number } | undefined;
  const updatedAtMs = ts && typeof ts.toMillis === 'function' ? ts.toMillis() : 0;
  if (!updatedAtMs) return null;
  return {
    updatedAtMs,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
  };
}

export interface SnapshotSyncMeta {
  fromCache: boolean;
  hasPendingWrites: boolean;
  docMetas: Record<string, ServerDocMeta>;
}

export async function fetchAllFirestoreFromServer(
  onMeta?: (docMetas: Record<string, ServerDocMeta>) => void
): Promise<Partial<AppData>> {
  const result: Partial<AppData> = {};
  const docMetas: Record<string, ServerDocMeta> = {};

  try {
    const [metaSnap, cajaSnap] = await Promise.all([
      getDocFromServer(doc(db, 'config', 'meta')),
      getDocFromServer(doc(db, 'config', 'caja')),
    ]);
    if (metaSnap.exists()) {
      const m = extractServerMeta(metaSnap.data());
      if (m) docMetas['config/meta'] = m;
      result.meta = stripMetaFields<MetaConfig>(metaSnap.data());
    }
    if (cajaSnap.exists()) {
      const m = extractServerMeta(cajaSnap.data());
      if (m) docMetas['config/caja'] = m;
      result.caja = stripMetaFields<CajaConfig>(cajaSnap.data());
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'config');
  }

  for (const colName of WORKSPACE_COLLECTIONS) {
    try {
      const snap = await getDocsFromServer(collection(db, colName));
      const items = snap.docs.map((d) => {
        const raw = d.data();
        const m = extractServerMeta(raw);
        if (m) docMetas[`${colName}/${d.id}`] = m;
        return stripMetaFields<any>(raw);
      });
      (result as any)[colName] = items;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  }

  onMeta?.(docMetas);
  return result;
}

export function subscribeToFirestoreData(
  onPatch: (patch: Partial<AppData>, syncMeta: SnapshotSyncMeta) => void,
  onError?: (error: Error, path: string) => void
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const handleSnapshotError = (error: unknown, op: OperationType, path: string) => {
    const code = (error as { code?: string })?.code || '';
    const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
    if (code === 'unavailable' || msg.includes('offline') || msg.includes('unavailable')) {
      console.warn(`Firestore listener temporarily offline (${path})`);
      return;
    }
    if (onError) {
      const wrapped = error instanceof Error ? error : new Error(String(error));
      console.error(`Firestore listener error (${op} ${path}):`, wrapped);
      onError(wrapped, path);
      return;
    }
    handleFirestoreError(error, op, path);
  };

  unsubs.push(
    onSnapshot(
      doc(db, 'config', 'meta'),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data();
          const m = extractServerMeta(raw);
          onPatch(
            { meta: stripMetaFields<MetaConfig>(raw) },
            {
              fromCache: snap.metadata.fromCache,
              hasPendingWrites: snap.metadata.hasPendingWrites,
              docMetas: m ? { 'config/meta': m } : {},
            }
          );
        }
      },
      (error) => handleSnapshotError(error, OperationType.GET, 'config/meta')
    )
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'config', 'caja'),
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.exists()) {
          const raw = snap.data();
          const m = extractServerMeta(raw);
          onPatch(
            { caja: stripMetaFields<CajaConfig>(raw) },
            {
              fromCache: snap.metadata.fromCache,
              hasPendingWrites: snap.metadata.hasPendingWrites,
              docMetas: m ? { 'config/caja': m } : {},
            }
          );
        }
      },
      (error) => handleSnapshotError(error, OperationType.GET, 'config/caja')
    )
  );

  for (const colName of WORKSPACE_COLLECTIONS) {
    unsubs.push(
      onSnapshot(
        collection(db, colName),
        { includeMetadataChanges: true },
        (snap) => {
          const docMetas: Record<string, ServerDocMeta> = {};
          const items = snap.docs.map((d) => {
            const raw = d.data();
            const m = extractServerMeta(raw);
            if (m) docMetas[`${colName}/${d.id}`] = m;
            return stripMetaFields<any>(raw);
          });
          onPatch({ [colName]: items } as Partial<AppData>, {
            fromCache: snap.metadata.fromCache,
            hasPendingWrites: snap.metadata.hasPendingWrites,
            docMetas,
          });
        },
        (error) => handleSnapshotError(error, OperationType.LIST, colName)
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

// Granular Firestore Write Operations
export async function fsSaveConfigMeta(meta: MetaConfig, updatedBy = 'local') {
  try {
    await setDoc(doc(db, 'config', 'meta'), toMetaDoc(meta, updatedBy));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/meta');
  }
}

export async function fsSaveConfigCaja(caja: CajaConfig, updatedBy = 'local') {
  try {
    await setDoc(doc(db, 'config', 'caja'), toCajaDoc(caja, updatedBy));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/caja');
  }
}

export async function fsUpdateSiguienteVale(siguienteVale: number, updatedBy = 'local') {
  try {
    await updateDoc(doc(db, 'config', 'meta'), stripUndefined({
      siguienteVale: Math.max(1, clampNum(siguienteVale, 1)),
      updatedBy: clampOptStr(updatedBy, 150),
      updatedAt: serverTimestamp(),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'config/meta');
  }
}

export async function fsSaveProduccionAndGasto(
  lote: ProduccionLote,
  gasto: GastoItem
) {
  const loteDoc = toProduccionDoc(lote);
  const gastoDoc = toGastoDoc(gasto);
  await commitInChunks([
    { type: 'set', col: 'produccion', id: loteDoc.id, data: loteDoc },
    { type: 'set', col: 'gastos', id: gastoDoc.id, data: gastoDoc },
  ]);
}

export async function fsDeleteProduccionAndGastos(loteId: string, linkedGastoIds: string[]) {
  const ops: BatchWriteOp[] = [{ type: 'delete', col: 'produccion', id: sanitizeDocId(loteId) }];
  for (const gid of linkedGastoIds) {
    ops.push({ type: 'delete', col: 'gastos', id: sanitizeDocId(gid) });
  }
  await commitInChunks(ops);
}

export async function fsAnnulProduccionAndGasto(
  lote: ProduccionLote,
  gasto: GastoItem | null
) {
  const loteDoc = toProduccionDoc(lote);
  const ops: BatchWriteOp[] = [{ type: 'set', col: 'produccion', id: loteDoc.id, data: loteDoc }];
  if (gasto) {
    const gastoDoc = toGastoDoc(gasto);
    ops.push({ type: 'set', col: 'gastos', id: gastoDoc.id, data: gastoDoc });
  }
  await commitInChunks(ops);
}

export async function fsSaveVentaAndNextVale(
  venta: VentaVale,
  nextSiguienteVale: number,
  updatedBy = 'local'
) {
  const ventaDoc = toVentaDoc(venta);
  const metaRef = doc(db, 'config', 'meta');
  const ventaRef = doc(db, 'ventas', ventaDoc.id);
  const minNextVale = Math.max(1, clampNum(nextSiguienteVale, 1));

  try {
    await runTransaction(db, async (tx) => {
      const metaSnap = await tx.get(metaRef);
      let resolvedNextVale = minNextVale;
      if (metaSnap.exists()) {
        const serverVale = Number(metaSnap.data()?.siguienteVale || 1);
        if (Number.isFinite(serverVale) && serverVale > resolvedNextVale) {
          resolvedNextVale = serverVale;
        }
      }

      tx.set(ventaRef, ventaDoc);
      if (metaSnap.exists()) {
        tx.update(
          metaRef,
          stripUndefined({
            siguienteVale: resolvedNextVale,
            updatedBy: clampOptStr(updatedBy, 150),
            updatedAt: serverTimestamp(),
          })
        );
      }
    });
  } catch (error) {
    // Allow error classification by outer retry handler when offline
    handleFirestoreError(error, OperationType.WRITE, `ventas/${ventaDoc.id}`);
  }
}

export async function fsSaveRepartoPagado(
  reparto: RepartoSemanal,
  gastos: GastoItem[]
) {
  const repDoc = toRepartoDoc(reparto);
  const ops: BatchWriteOp[] = [{ type: 'set', col: 'repartos', id: repDoc.id, data: repDoc }];
  for (const g of gastos) {
    const gDoc = toGastoDoc(g);
    ops.push({ type: 'set', col: 'gastos', id: gDoc.id, data: gDoc });
  }
  await commitInChunks(ops);
}

export async function fsDeshacerRepartoPagado(
  reparto: RepartoSemanal,
  annulledGastos: GastoItem[],
  legacyLinkedGastoIds: string[]
) {
  const repDoc = toRepartoDoc(reparto);
  const ops: BatchWriteOp[] = [{ type: 'set', col: 'repartos', id: repDoc.id, data: repDoc }];
  if (annulledGastos.length > 0) {
    for (const g of annulledGastos) {
      const gDoc = toGastoDoc(g);
      ops.push({ type: 'set', col: 'gastos', id: gDoc.id, data: gDoc });
    }
  } else {
    for (const gid of legacyLinkedGastoIds) {
      ops.push({ type: 'delete', col: 'gastos', id: sanitizeDocId(gid) });
    }
  }
  await commitInChunks(ops);
}

export async function fsSaveReglasReparto(
  meta: MetaConfig,
  updatedRepartos: RepartoSemanal[],
  updatedBy = 'local'
) {
  const ops: BatchWriteOp[] = [
    { type: 'set', col: 'config', id: 'meta', data: toMetaDoc(meta, updatedBy) },
  ];
  for (const r of updatedRepartos) {
    const d = toRepartoDoc(r);
    ops.push({ type: 'set', col: 'repartos', id: d.id, data: d });
  }
  await commitInChunks(ops);
}

export async function fsSaveClienteAndRefs(
  cliente: Cliente,
  updatedVentas: VentaVale[],
  updatedFacturas: FacturaItem[]
) {
  const ops: BatchWriteOp[] = [];
  const cliDoc = toClienteDoc(cliente);
  ops.push({ type: 'set', col: 'clientes', id: cliDoc.id, data: cliDoc });
  for (const v of updatedVentas) {
    const d = toVentaDoc(v);
    ops.push({ type: 'set', col: 'ventas', id: d.id, data: d });
  }
  for (const f of updatedFacturas) {
    const d = toFacturaDoc(f);
    ops.push({ type: 'set', col: 'facturas', id: d.id, data: d });
  }
  await commitInChunks(ops);
}

export async function fsSetEntity(
  col: WorkspaceCollectionName,
  entity: any
) {
  let docData: Record<string, unknown>;
  switch (col) {
    case 'repartos':
      docData = toRepartoDoc(entity);
      break;
    case 'clientes':
      docData = toClienteDoc(entity);
      break;
    case 'productos':
      docData = toProductoDoc(entity);
      break;
    case 'produccion':
      docData = toProduccionDoc(entity);
      break;
    case 'ventas':
      docData = toVentaDoc(entity);
      break;
    case 'gastos':
      docData = toGastoDoc(entity);
      break;
    case 'almacen':
      docData = toAlmacenDoc(entity);
      break;
    case 'facturas':
      docData = toFacturaDoc(entity);
      break;
    case 'justificaciones':
      docData = toJustificacionDoc(entity);
      break;
    case 'recetas':
      docData = toRecetaDoc(entity);
      break;
  }
  const id = String(docData.id);
  try {
    await setDoc(doc(db, col, id), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${col}/${id}`);
  }
}

export async function fsDeleteEntity(col: WorkspaceCollectionName, id: string) {
  const safeId = sanitizeDocId(id);
  try {
    await deleteDoc(doc(db, col, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${col}/${safeId}`);
  }
}

/**
 * Checks Firestore server timestamps for edited/deleted documents against the
 * base version captured when the operation was queued, preventing silent overwrites.
 */
export async function checkRemoteConflicts(
  paths: string[],
  baseVersions: Record<string, number>
): Promise<SyncConflictInfo | null> {
  for (const fullPath of paths) {
    const baseMs = baseVersions[fullPath];
    if (!baseMs) continue;
    const parts = fullPath.split('/');
    if (parts.length !== 2) continue;
    const [colName, docId] = parts;
    const safeId = colName === 'config' ? docId : sanitizeDocId(docId);

    try {
      const snap = await getDocFromServer(doc(db, colName, safeId));
      if (!snap.exists()) {
        return {
          path: fullPath,
          detectedAt: new Date().toISOString(),
          remoteDeleted: true,
          reason: `El registro (${fullPath}) fue eliminado en otro equipo mientras trabajabas sin conexión.`,
        };
      }
      const raw = snap.data();
      const meta = extractServerMeta(raw);
      if (meta && meta.updatedAtMs > baseMs) {
        return {
          path: fullPath,
          detectedAt: new Date().toISOString(),
          remoteUpdatedAt: new Date(meta.updatedAtMs).toISOString(),
          remoteUpdatedBy: meta.updatedBy,
          remoteData: stripMetaFields<Record<string, unknown>>(raw),
          reason: `El registro (${fullPath}) fue modificado en otro equipo (${new Date(meta.updatedAtMs).toLocaleString('es-CU')}) después de tu última lectura.`,
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, fullPath);
    }
  }
  return null;
}

/**
 * Executes a persisted queued operation against Firestore with server conflict detection.
 */
export async function executePendingSyncOperation(
  op: PendingSyncOperation,
  skipConflictCheck = false
): Promise<{ ok: true; updatedMetas: Record<string, ServerDocMeta> } | { ok: false; conflict: SyncConflictInfo }> {
  if (!skipConflictCheck && op.checkConflictPaths.length > 0) {
    const conflict = await checkRemoteConflicts(op.checkConflictPaths, op.baseVersions);
    if (conflict) {
      return { ok: false, conflict };
    }
  }

  const actor = op.actorEmail || 'local';
  const payload = op.payload;

  switch (payload.kind) {
    case 'produccion_save':
      if (payload.gasto) {
        await fsSaveProduccionAndGasto(payload.lote, payload.gasto);
      } else {
        await fsSetEntity('produccion', payload.lote);
      }
      break;
    case 'produccion_delete':
      await fsDeleteProduccionAndGastos(payload.loteId, payload.linkedGastoIds);
      break;
    case 'produccion_annul':
      await fsAnnulProduccionAndGasto(payload.lote, payload.gasto);
      break;
    case 'venta_create':
      await fsSaveVentaAndNextVale(payload.venta, payload.nextSiguienteVale, actor);
      break;
    case 'entity_set':
      await fsSetEntity(payload.col, payload.entity);
      break;
    case 'entity_delete':
      await fsDeleteEntity(payload.col, payload.entityId);
      break;
    case 'reparto_pagar':
      await fsSaveRepartoPagado(payload.reparto, payload.gastos);
      break;
    case 'reparto_deshacer':
      await fsDeshacerRepartoPagado(
        payload.reparto,
        payload.annulledGastos || [],
        payload.linkedGastoIds || []
      );
      break;
    case 'reparto_reglas':
      await fsSaveReglasReparto(payload.meta, payload.updatedRepartos, actor);
      break;
    case 'cliente_save_refs':
      await fsSaveClienteAndRefs(payload.cliente, payload.updatedVentas, payload.updatedFacturas);
      break;
    case 'config_meta_save':
      await fsSaveConfigMeta(payload.meta, actor);
      break;
    case 'config_caja_save':
      await fsSaveConfigCaja(payload.caja, actor);
      break;
    case 'justificacion_replace':
      for (const rid of payload.replacedIds) {
        await fsDeleteEntity('justificaciones', rid);
      }
      await fsSetEntity('justificaciones', payload.newJust);
      break;
    case 'usuario_sync':
      // Legacy user sync operations are no-ops while access/roles are disabled
      break;
  }

  // Refresh server timestamps for touched non-deleted paths
  const updatedMetas: Record<string, ServerDocMeta> = {};
  if (payload.kind !== 'produccion_delete' && payload.kind !== 'entity_delete' && payload.kind !== 'usuario_sync') {
    for (const fullPath of op.targetPaths) {
      const parts = fullPath.split('/');
      if (parts.length !== 2) continue;
      const [colName, docId] = parts;
      const safeId = colName === 'config' ? docId : sanitizeDocId(docId);
      try {
        const snap = await getDocFromServer(doc(db, colName, safeId));
        if (snap.exists()) {
          const m = extractServerMeta(snap.data());
          if (m) updatedMetas[fullPath] = m;
        }
      } catch {
        // Snapshot listener will update metadata when online
      }
    }
  }

  return { ok: true, updatedMetas };
}
