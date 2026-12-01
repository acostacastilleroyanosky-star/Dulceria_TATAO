import {
  collection,
  doc,
  FieldValue,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './firebase';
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
  UsuarioAutorizado,
  VentaVale,
} from '../types';

export const PRIMARY_ADMIN_EMAIL = 'acostacastilleroyanosky@gmail.com';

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

export function isPrimaryAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === PRIMARY_ADMIN_EMAIL;
}

export function sanitizeDocId(id: string): string {
  const cleaned = String(id || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || generateUniqueId('doc');
}

export function emailToKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_')
    .slice(0, 128);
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

export function buildAllowedEmails(usuarios: UsuarioAutorizado[] = []): string[] {
  const set = new Set<string>([PRIMARY_ADMIN_EMAIL]);
  for (const u of usuarios) {
    if (u && u.activo !== false && u.email) {
      const clean = u.email.trim().toLowerCase().slice(0, 150);
      if (clean && set.size < 20) {
        set.add(clean);
      }
    }
  }
  return Array.from(set);
}

// Payload sanitizers synced with firebase-blueprint.json & firestore.rules
function toMetaDoc(meta: MetaConfig, allowedEmails: string[], updatedBy?: string) {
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
    allowedEmails,
    updatedBy: clampOptStr(updatedBy, 150),
    updatedAt: serverTimestamp(),
  });
}

function toCajaDoc(caja: CajaConfig, allowedEmails: string[], updatedBy?: string) {
  return stripUndefined({
    saldoInicial: clampNum(caja.saldoInicial, 0),
    fechaInicio: clampStr(caja.fechaInicio, 20, '2026-09-21'),
    allowedEmails,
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

function toRepartoDoc(r: RepartoSemanal, allowedEmails: string[]) {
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
    allowedEmails,
    updatedAt: serverTimestamp(),
  });
}

function toClienteDoc(c: Cliente, allowedEmails: string[]) {
  const id = sanitizeDocId(c.id);
  return stripUndefined({
    id,
    nombre: clampStr(c.nombre, 150, 'Cliente'),
    telefono: clampStr(c.telefono, 50, ''),
    email: clampOptStr(c.email, 150),
    ci: clampOptStr(c.ci, 50),
    direccion: clampOptStr(c.direccion, 300),
    allowedEmails,
    updatedAt: serverTimestamp(),
  });
}

function toProductoDoc(p: Producto, allowedEmails: string[]) {
  const id = sanitizeDocId(p.id);
  return stripUndefined({
    id,
    nombre: clampStr(p.nombre, 120, 'Producto'),
    costoUnitario: p.costoUnitario === null || p.costoUnitario === undefined ? null : clampNum(p.costoUnitario, 0),
    precioVigente: clampNonNegNum(p.precioVigente, 0),
    historicoPrecios: Array.isArray(p.historicoPrecios) ? p.historicoPrecios.slice(0, 100) : [],
    activo: p.activo !== false,
    allowedEmails,
    updatedAt: serverTimestamp(),
  });
}

function toProduccionDoc(l: ProduccionLote, allowedEmails: string[]) {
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
    allowedEmails,
    updatedAt: serverTimestamp(),
  });
}

function toVentaDoc(v: VentaVale, allowedEmails: string[]) {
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
    allowedEmails,
    updatedAt: serverTimestamp(),
  });
}

function toGastoDoc(g: GastoItem, allowedEmails: string[]) {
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
    allowedEmails,
    updatedAt: serverTimestamp(),
  });
}

function toAlmacenDoc(a: AlmacenItem, allowedEmails: string[]) {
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
    allowedEmails,
    updatedAt: serverTimestamp(),
  });
}

function toFacturaDoc(f: FacturaItem, allowedEmails: string[]) {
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
    allowedEmails,
    updatedAt: serverTimestamp(),
  });
}

function toJustificacionDoc(j: JustificacionDiferencia, allowedEmails: string[]) {
  const id = sanitizeDocId(j.id);
  return stripUndefined({
    id,
    fecha: clampStr(j.fecha, 20),
    producto: clampOptStr(j.producto, 120),
    nota: clampStr(j.nota, 1000),
    fechaRegistro: clampStr(j.fechaRegistro, 40),
    allowedEmails,
    updatedAt: serverTimestamp(),
  });
}

function toRecetaDoc(r: Receta, allowedEmails: string[]) {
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
    allowedEmails,
    updatedAt: serverTimestamp(),
  });
}

function normalizeRole(rol: unknown): 'Administrador' | 'Operador' | 'Lector' {
  if (rol === 'Administrador' || rol === 'Operador' || rol === 'Lector') return rol;
  return 'Lector';
}

function toUsuarioDoc(u: UsuarioAutorizado) {
  const id = sanitizeDocId(u.id);
  return stripUndefined({
    id,
    email: clampStr((u.email || '').trim().toLowerCase(), 150, PRIMARY_ADMIN_EMAIL),
    nombre: clampOptStr(u.nombre, 120),
    rol: normalizeRole(u.rol),
    fechaAgregado: clampStr(u.fechaAgregado, 30, new Date().toISOString().slice(0, 10)),
    activo: Boolean(u.activo),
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

export type UserAccessDenyReason =
  | 'unverified_email'
  | 'not_registered'
  | 'inactive'
  | 'invalid_role'
  | 'permission_error';

export interface UserAccessResult {
  authorized: boolean;
  rol: 'Administrador' | 'Operador' | 'Lector' | null;
  reason?: UserAccessDenyReason;
  emailKey: string;
}

export async function checkUserAccess(
  email: string,
  emailVerified = true
): Promise<UserAccessResult> {
  const key = emailToKey(email);
  if (!emailVerified) {
    return { authorized: false, rol: null, reason: 'unverified_email', emailKey: key };
  }
  if (isPrimaryAdminEmail(email)) {
    return { authorized: true, rol: 'Administrador', emailKey: key };
  }
  const path = `email_roles/${key}`;
  try {
    const snap = await getDocFromServer(doc(db, 'email_roles', key));
    if (!snap.exists()) {
      return { authorized: false, rol: null, reason: 'not_registered', emailKey: key };
    }
    const data = snap.data();
    if (data?.activo !== true) {
      return { authorized: false, rol: null, reason: 'inactive', emailKey: key };
    }
    if (['Administrador', 'Operador', 'Lector'].includes(data?.rol)) {
      return { authorized: true, rol: data.rol, emailKey: key };
    }
    return { authorized: false, rol: null, reason: 'invalid_role', emailKey: key };
  } catch (error) {
    // Permission denied means user does not have an authorized role doc or failed rule checks
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      console.warn(`Access check denied by Firestore rules at ${path}:`, error.message);
      return { authorized: false, rol: null, reason: 'permission_error', emailKey: key };
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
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

function buildSeedOps(appData: AppData, userEmail: string, includeUsers: boolean): BatchWriteOp[] {
  const usuarios = (appData.usuariosAutorizados || []).filter(
    (u) => u && typeof u.email === 'string' && u.email.trim().length >= 3
  );
  const allowedEmails = buildAllowedEmails(usuarios);
  const ops: BatchWriteOp[] = [];

  ops.push({
    type: 'set',
    col: 'config',
    id: 'caja',
    data: toCajaDoc(appData.caja, allowedEmails, userEmail),
  });

  for (const r of appData.repartos || []) {
    const d = toRepartoDoc(r, allowedEmails);
    ops.push({ type: 'set', col: 'repartos', id: d.id, data: d });
  }
  for (const c of appData.clientes || []) {
    const d = toClienteDoc(c, allowedEmails);
    ops.push({ type: 'set', col: 'clientes', id: d.id, data: d });
  }
  for (const p of appData.productos || []) {
    const d = toProductoDoc(p, allowedEmails);
    ops.push({ type: 'set', col: 'productos', id: d.id, data: d });
  }
  for (const l of appData.produccion || []) {
    const d = toProduccionDoc(l, allowedEmails);
    ops.push({ type: 'set', col: 'produccion', id: d.id, data: d });
  }
  for (const v of appData.ventas || []) {
    const d = toVentaDoc(v, allowedEmails);
    ops.push({ type: 'set', col: 'ventas', id: d.id, data: d });
  }
  for (const g of appData.gastos || []) {
    const d = toGastoDoc(g, allowedEmails);
    ops.push({ type: 'set', col: 'gastos', id: d.id, data: d });
  }
  for (const a of appData.almacen || []) {
    const d = toAlmacenDoc(a, allowedEmails);
    ops.push({ type: 'set', col: 'almacen', id: d.id, data: d });
  }
  for (const f of (appData.facturas || []).filter((x) => !x.id?.startsWith('fac-vale-'))) {
    const d = toFacturaDoc(f, allowedEmails);
    ops.push({ type: 'set', col: 'facturas', id: d.id, data: d });
  }
  for (const j of appData.justificaciones || []) {
    const d = toJustificacionDoc(j, allowedEmails);
    ops.push({ type: 'set', col: 'justificaciones', id: d.id, data: d });
  }
  for (const rec of appData.recetas || []) {
    const d = toRecetaDoc(rec, allowedEmails);
    ops.push({ type: 'set', col: 'recetas', id: d.id, data: d });
  }

  if (includeUsers) {
    for (const u of usuarios) {
      const d = toUsuarioDoc(u);
      ops.push({ type: 'set', col: 'usuarios_autorizados', id: d.id, data: d });
      ops.push({
        type: 'set',
        col: 'email_roles',
        id: emailToKey(u.email),
        data: {
          rol: normalizeRole(u.rol),
          activo: Boolean(u.activo),
          updatedAt: serverTimestamp(),
        },
      });
    }
  }

  // Write config/meta LAST so incomplete seed attempts never mark the DB as seeded
  ops.push({
    type: 'set',
    col: 'config',
    id: 'meta',
    data: toMetaDoc(appData.meta, allowedEmails, userEmail),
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
  userEmail: string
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

  // Only an admin can seed config/meta on an empty DB
  const rawDataset = await getInitialDataset();
  const { data: repairedDataset } = repairDatasetIntegrity(rawDataset);
  const verification = verifyDatasetIntegrity(repairedDataset);
  if (!verification.valid) {
    throw new Error(`Verificación previa a migración Firestore falló: ${verification.errors.slice(0, 3).join(' ')}`);
  }
  const ops = buildSeedOps(repairedDataset, userEmail, isPrimaryAdminEmail(userEmail));
  await commitInChunks(ops);
  return { seeded: true };
}

export async function replaceAllFirestoreData(
  appData: AppData,
  userEmail: string
): Promise<void> {
  const isAdminUser = isPrimaryAdminEmail(userEmail);
  const qCol = (colName: string) =>
    isAdminUser
      ? collection(db, colName)
      : query(collection(db, colName), where('allowedEmails', 'array-contains', userEmail.toLowerCase()));

  const { data: repairedDataset } = repairDatasetIntegrity(appData);
  const verification = verifyDatasetIntegrity(repairedDataset);
  if (!verification.valid) {
    throw new Error(`Verificación previa a sincronización Firestore falló: ${verification.errors.slice(0, 3).join(' ')}`);
  }

  const ops = buildSeedOps(repairedDataset, userEmail, isAdminUser);
  const newIdsByCol = new Map<string, Set<string>>();
  for (const op of ops) {
    if (!newIdsByCol.has(op.col)) newIdsByCol.set(op.col, new Set());
    newIdsByCol.get(op.col)!.add(op.id);
  }

  const deleteOps: BatchWriteOp[] = [];
  for (const colName of WORKSPACE_COLLECTIONS) {
    try {
      const snap = await getDocsFromServer(qCol(colName));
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
  userEmail: string,
  isPrimaryAdmin: boolean,
  onMeta?: (docMetas: Record<string, ServerDocMeta>) => void
): Promise<Partial<AppData>> {
  const qCol = (colName: string) =>
    isPrimaryAdmin
      ? collection(db, colName)
      : query(collection(db, colName), where('allowedEmails', 'array-contains', userEmail.toLowerCase()));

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
      const snap = await getDocsFromServer(qCol(colName));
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

  if (isPrimaryAdmin) {
    try {
      const usrSnap = await getDocsFromServer(collection(db, 'usuarios_autorizados'));
      result.usuariosAutorizados = usrSnap.docs.map((d) => {
        const raw = d.data();
        const m = extractServerMeta(raw);
        if (m) docMetas[`usuarios_autorizados/${d.id}`] = m;
        return stripMetaFields<UsuarioAutorizado>(raw);
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'usuarios_autorizados');
    }
  }

  onMeta?.(docMetas);
  return result;
}

export function subscribeToFirestoreData(
  userEmail: string,
  isPrimaryAdmin: boolean,
  onPatch: (patch: Partial<AppData>, syncMeta: SnapshotSyncMeta) => void,
  onError?: (error: Error, path: string) => void
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  const qCol = (colName: string) =>
    isPrimaryAdmin
      ? collection(db, colName)
      : query(collection(db, colName), where('allowedEmails', 'array-contains', userEmail.toLowerCase()));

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
        qCol(colName),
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

  if (isPrimaryAdmin) {
    unsubs.push(
      onSnapshot(
        collection(db, 'usuarios_autorizados'),
        { includeMetadataChanges: true },
        (snap) => {
          const docMetas: Record<string, ServerDocMeta> = {};
          const items = snap.docs.map((d) => {
            const raw = d.data();
            const m = extractServerMeta(raw);
            if (m) docMetas[`usuarios_autorizados/${d.id}`] = m;
            return stripMetaFields<UsuarioAutorizado>(raw);
          });
          onPatch({ usuariosAutorizados: items }, {
            fromCache: snap.metadata.fromCache,
            hasPendingWrites: snap.metadata.hasPendingWrites,
            docMetas,
          });
        },
        (error) => handleSnapshotError(error, OperationType.LIST, 'usuarios_autorizados')
      )
    );
  }

  return () => {
    unsubs.forEach((u) => u());
  };
}

// Granular Firestore Write Operations
export async function fsSaveConfigMeta(meta: MetaConfig, allowedEmails: string[], updatedBy?: string) {
  try {
    await setDoc(doc(db, 'config', 'meta'), toMetaDoc(meta, allowedEmails, updatedBy));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/meta');
  }
}

export async function fsSaveConfigCaja(caja: CajaConfig, allowedEmails: string[], updatedBy?: string) {
  try {
    await setDoc(doc(db, 'config', 'caja'), toCajaDoc(caja, allowedEmails, updatedBy));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'config/caja');
  }
}

export async function fsUpdateSiguienteVale(siguienteVale: number, updatedBy?: string) {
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
  gasto: GastoItem,
  allowedEmails: string[]
) {
  const loteDoc = toProduccionDoc(lote, allowedEmails);
  const gastoDoc = toGastoDoc(gasto, allowedEmails);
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
  gasto: GastoItem | null,
  allowedEmails: string[]
) {
  const loteDoc = toProduccionDoc(lote, allowedEmails);
  const ops: BatchWriteOp[] = [{ type: 'set', col: 'produccion', id: loteDoc.id, data: loteDoc }];
  if (gasto) {
    const gastoDoc = toGastoDoc(gasto, allowedEmails);
    ops.push({ type: 'set', col: 'gastos', id: gastoDoc.id, data: gastoDoc });
  }
  await commitInChunks(ops);
}

export async function fsSaveVentaAndNextVale(
  venta: VentaVale,
  nextSiguienteVale: number,
  allowedEmails: string[],
  updatedBy?: string
) {
  let resolvedNextVale = Math.max(1, clampNum(nextSiguienteVale, 1));
  try {
    const metaSnap = await getDocFromServer(doc(db, 'config', 'meta'));
    if (metaSnap.exists()) {
      const serverVale = Number(metaSnap.data()?.siguienteVale || 1);
      if (Number.isFinite(serverVale) && serverVale > resolvedNextVale) {
        resolvedNextVale = serverVale;
      }
    }
  } catch (error) {
    // Allow error classification by outer retry handler when offline
    handleFirestoreError(error, OperationType.GET, 'config/meta');
  }

  const ventaDoc = toVentaDoc(venta, allowedEmails);
  await commitInChunks([
    { type: 'set', col: 'ventas', id: ventaDoc.id, data: ventaDoc },
    {
      type: 'update',
      col: 'config',
      id: 'meta',
      data: stripUndefined({
        siguienteVale: resolvedNextVale,
        updatedBy: clampOptStr(updatedBy, 150),
        updatedAt: serverTimestamp(),
      }),
    },
  ]);
}

export async function fsSaveRepartoPagado(
  reparto: RepartoSemanal,
  gastos: GastoItem[],
  allowedEmails: string[]
) {
  const repDoc = toRepartoDoc(reparto, allowedEmails);
  const ops: BatchWriteOp[] = [{ type: 'set', col: 'repartos', id: repDoc.id, data: repDoc }];
  for (const g of gastos) {
    const gDoc = toGastoDoc(g, allowedEmails);
    ops.push({ type: 'set', col: 'gastos', id: gDoc.id, data: gDoc });
  }
  await commitInChunks(ops);
}

export async function fsDeshacerRepartoPagado(
  reparto: RepartoSemanal,
  annulledGastos: GastoItem[],
  legacyLinkedGastoIds: string[],
  allowedEmails: string[]
) {
  const repDoc = toRepartoDoc(reparto, allowedEmails);
  const ops: BatchWriteOp[] = [{ type: 'set', col: 'repartos', id: repDoc.id, data: repDoc }];
  if (annulledGastos.length > 0) {
    for (const g of annulledGastos) {
      const gDoc = toGastoDoc(g, allowedEmails);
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
  allowedEmails: string[],
  updatedBy?: string
) {
  const ops: BatchWriteOp[] = [
    { type: 'set', col: 'config', id: 'meta', data: toMetaDoc(meta, allowedEmails, updatedBy) },
  ];
  for (const r of updatedRepartos) {
    const d = toRepartoDoc(r, allowedEmails);
    ops.push({ type: 'set', col: 'repartos', id: d.id, data: d });
  }
  await commitInChunks(ops);
}

export async function fsSaveClienteAndRefs(
  cliente: Cliente,
  updatedVentas: VentaVale[],
  updatedFacturas: FacturaItem[],
  allowedEmails: string[]
) {
  const ops: BatchWriteOp[] = [];
  const cliDoc = toClienteDoc(cliente, allowedEmails);
  ops.push({ type: 'set', col: 'clientes', id: cliDoc.id, data: cliDoc });
  for (const v of updatedVentas) {
    const d = toVentaDoc(v, allowedEmails);
    ops.push({ type: 'set', col: 'ventas', id: d.id, data: d });
  }
  for (const f of updatedFacturas) {
    const d = toFacturaDoc(f, allowedEmails);
    ops.push({ type: 'set', col: 'facturas', id: d.id, data: d });
  }
  await commitInChunks(ops);
}

export async function fsSetEntity(
  col: WorkspaceCollectionName,
  entity: any,
  allowedEmails: string[]
) {
  let docData: Record<string, unknown>;
  switch (col) {
    case 'repartos':
      docData = toRepartoDoc(entity, allowedEmails);
      break;
    case 'clientes':
      docData = toClienteDoc(entity, allowedEmails);
      break;
    case 'productos':
      docData = toProductoDoc(entity, allowedEmails);
      break;
    case 'produccion':
      docData = toProduccionDoc(entity, allowedEmails);
      break;
    case 'ventas':
      docData = toVentaDoc(entity, allowedEmails);
      break;
    case 'gastos':
      docData = toGastoDoc(entity, allowedEmails);
      break;
    case 'almacen':
      docData = toAlmacenDoc(entity, allowedEmails);
      break;
    case 'facturas':
      docData = toFacturaDoc(entity, allowedEmails);
      break;
    case 'justificaciones':
      docData = toJustificacionDoc(entity, allowedEmails);
      break;
    case 'recetas':
      docData = toRecetaDoc(entity, allowedEmails);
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

function sameAllowedEmails(existing: unknown, target: string[]): boolean {
  if (!Array.isArray(existing) || existing.length !== target.length) return false;
  const setA = new Set(existing.map((e) => String(e).trim().toLowerCase()));
  if (setA.size !== target.length) return false;
  return target.every((e) => setA.has(e));
}

async function resolveTargetAllowedEmails(
  nextUsuariosList: UsuarioAutorizado[],
  actorIsPrimary: boolean,
  forcedOp?: { action: 'upsert' | 'delete'; email: string; activo: boolean }
): Promise<string[]> {
  const set = new Set<string>([PRIMARY_ADMIN_EMAIL]);

  if (!actorIsPrimary) {
    try {
      const metaSnap = await getDocFromServer(doc(db, 'config', 'meta'));
      const serverAllowed = metaSnap.exists() ? metaSnap.data()?.allowedEmails : null;
      if (Array.isArray(serverAllowed)) {
        for (const item of serverAllowed) {
          const clean = String(item || '').trim().toLowerCase().slice(0, 150);
          if (clean) set.add(clean);
        }
      }
    } catch {
      // Fall back to local list if config/meta cannot be read
    }
  }

  for (const u of nextUsuariosList) {
    if (!u?.email) continue;
    const clean = u.email.trim().toLowerCase().slice(0, 150);
    if (!clean) continue;
    if (u.activo === false && !isPrimaryAdminEmail(clean)) {
      set.delete(clean);
    } else {
      set.add(clean);
    }
  }

  if (forcedOp) {
    const targetEmail = forcedOp.email.trim().toLowerCase().slice(0, 150);
    if (targetEmail && !isPrimaryAdminEmail(targetEmail)) {
      if (forcedOp.action === 'delete' || !forcedOp.activo) {
        set.delete(targetEmail);
      } else {
        set.add(targetEmail);
      }
    }
  }

  return [
    PRIMARY_ADMIN_EMAIL,
    ...Array.from(set).filter((e) => e !== PRIMARY_ADMIN_EMAIL),
  ].slice(0, 20);
}

async function propagateAllowedEmailsResilient(
  allowedEmails: string[],
  actorEmail: string
): Promise<{ updatedCount: number; failedPaths: string[] }> {
  const actorIsPrimary = isPrimaryAdminEmail(actorEmail);
  const propOps: BatchWriteOp[] = [];
  const rawDocsByKey = new Map<string, Record<string, unknown>>();
  let updatedCount = 0;
  const failedPaths: string[] = [];

  const queueIfNeeded = (
    col: string,
    id: string,
    raw: Record<string, unknown> | undefined
  ) => {
    if (!raw) return;
    if (sameAllowedEmails(raw.allowedEmails, allowedEmails)) return;
    rawDocsByKey.set(`${col}/${id}`, raw);
    propOps.push({
      type: 'update',
      col,
      id,
      data: { allowedEmails, updatedAt: serverTimestamp() },
    });
  };

  try {
    const [metaSnap, cajaSnap] = await Promise.all([
      getDocFromServer(doc(db, 'config', 'meta')),
      getDocFromServer(doc(db, 'config', 'caja')),
    ]);
    if (metaSnap.exists()) queueIfNeeded('config', 'meta', metaSnap.data());
    if (cajaSnap.exists()) queueIfNeeded('config', 'caja', cajaSnap.data());
  } catch (err) {
    console.warn('No se pudo leer config/meta o config/caja para propagar allowedEmails:', err);
  }

  for (const colName of WORKSPACE_COLLECTIONS) {
    try {
      const colQuery = actorIsPrimary
        ? collection(db, colName)
        : query(collection(db, colName), where('allowedEmails', 'array-contains', actorEmail));
      const snap = await getDocsFromServer(colQuery);
      snap.forEach((d) => {
        queueIfNeeded(colName, d.id, d.data());
      });
    } catch (err) {
      console.warn(`No se pudo listar ${colName} para propagar allowedEmails:`, err);
      failedPaths.push(colName);
    }
  }

  if (propOps.length === 0) {
    return { updatedCount: 0, failedPaths };
  }

  const CHUNK_SIZE = 150;
  for (let i = 0; i < propOps.length; i += CHUNK_SIZE) {
    const chunk = propOps.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const op of chunk) {
      batch.update(doc(db, op.col, op.id), op.data!);
    }
    try {
      await batch.commit();
      updatedCount += chunk.length;
    } catch (batchErr) {
      // Fallback per-doc: sanitize & rewrite legacy docs instead of rolling back user auth
      console.warn('Batch update de allowedEmails falló; aplicando actualización individual segura:', batchErr);
      for (const op of chunk) {
        const key = `${op.col}/${op.id}`;
        const raw = rawDocsByKey.get(key);
        try {
          await updateDoc(doc(db, op.col, op.id), {
            allowedEmails,
            updatedAt: serverTimestamp(),
          });
          updatedCount++;
        } catch {
          if (raw) {
            try {
              if (op.col === 'config' && op.id === 'meta') {
                await setDoc(
                  doc(db, 'config', 'meta'),
                  toMetaDoc(stripMetaFields<MetaConfig>(raw), allowedEmails, actorEmail)
                );
                updatedCount++;
              } else if (op.col === 'config' && op.id === 'caja') {
                await setDoc(
                  doc(db, 'config', 'caja'),
                  toCajaDoc(stripMetaFields<CajaConfig>(raw), allowedEmails, actorEmail)
                );
                updatedCount++;
              } else if ((WORKSPACE_COLLECTIONS as readonly string[]).includes(op.col)) {
                await fsSetEntity(
                  op.col as WorkspaceCollectionName,
                  stripMetaFields<any>(raw),
                  allowedEmails
                );
                updatedCount++;
              }
            } catch (sanitizeErr) {
              console.warn(`No se pudo actualizar allowedEmails en ${key}:`, sanitizeErr);
              failedPaths.push(key);
            }
          } else {
            failedPaths.push(key);
          }
        }
      }
    }
  }

  return { updatedCount, failedPaths };
}

export async function fsSaveUsuarioAndSyncAllowedEmails(
  action: 'upsert' | 'delete',
  usuario: UsuarioAutorizado,
  nextUsuariosList: UsuarioAutorizado[],
  actorEmail?: string
) {
  const actor = (actorEmail || auth.currentUser?.email || PRIMARY_ADMIN_EMAIL).trim().toLowerCase();
  const actorIsPrimary = isPrimaryAdminEmail(actor);
  const safeId = sanitizeDocId(usuario.id);
  const cleanEmail = (usuario.email || '').trim().toLowerCase().slice(0, 150);
  const emailKey = emailToKey(cleanEmail);

  // 1. Commit auth documents FIRST in an isolated 2-op batch so legacy workspace docs never block user login
  const authOps: BatchWriteOp[] = [];
  if (action === 'upsert') {
    const cleanUsuario: UsuarioAutorizado = {
      ...usuario,
      email: cleanEmail,
      rol: normalizeRole(usuario.rol),
      activo: Boolean(usuario.activo),
    };
    authOps.push({
      type: 'set',
      col: 'usuarios_autorizados',
      id: safeId,
      data: toUsuarioDoc(cleanUsuario),
    });
    authOps.push({
      type: 'set',
      col: 'email_roles',
      id: emailKey,
      data: {
        rol: normalizeRole(cleanUsuario.rol),
        activo: Boolean(cleanUsuario.activo),
        updatedAt: serverTimestamp(),
      },
    });
  } else if (!isPrimaryAdminEmail(cleanEmail)) {
    authOps.push({ type: 'delete', col: 'usuarios_autorizados', id: safeId });
    authOps.push({ type: 'delete', col: 'email_roles', id: emailKey });
  }

  if (authOps.length > 0) {
    await commitInChunks(authOps);
  }

  // 2. Propagate allowedEmails across config and workspace documents resiliently
  const allowedEmails = await resolveTargetAllowedEmails(nextUsuariosList, actorIsPrimary, {
    action,
    email: cleanEmail,
    activo: Boolean(usuario.activo),
  });
  await propagateAllowedEmailsResilient(allowedEmails, actor);
}

export async function reconcileAuthorizedUsersInFirestore(
  localUsuarios: UsuarioAutorizado[],
  actorEmail?: string
): Promise<{
  syncedUsersCount: number;
  propagatedDocsCount: number;
  failedPaths: string[];
}> {
  const actor = (actorEmail || auth.currentUser?.email || PRIMARY_ADMIN_EMAIL).trim().toLowerCase();
  const actorIsPrimary = isPrimaryAdminEmail(actor);

  const mergedByEmail = new Map<string, UsuarioAutorizado>();
  for (const u of localUsuarios || []) {
    if (!u?.email) continue;
    const cleanEmail = u.email.trim().toLowerCase().slice(0, 150);
    if (!cleanEmail) continue;
    mergedByEmail.set(cleanEmail, {
      ...u,
      id: sanitizeDocId(u.id),
      email: cleanEmail,
      rol: normalizeRole(u.rol),
      activo: Boolean(u.activo),
    });
  }

  const serverRolesByKey = new Map<string, { rol?: string; activo?: boolean }>();
  const serverUsuariosById = new Map<string, UsuarioAutorizado>();

  if (actorIsPrimary) {
    try {
      const [usrSnap, roleSnap] = await Promise.all([
        getDocsFromServer(collection(db, 'usuarios_autorizados')),
        getDocsFromServer(collection(db, 'email_roles')),
      ]);
      usrSnap.forEach((d) => {
        const u = stripMetaFields<UsuarioAutorizado>(d.data());
        serverUsuariosById.set(d.id, u);
        const cleanEmail = (u.email || '').trim().toLowerCase();
        if (cleanEmail && !mergedByEmail.has(cleanEmail)) {
          mergedByEmail.set(cleanEmail, u);
        }
      });
      roleSnap.forEach((d) => {
        const data = d.data();
        serverRolesByKey.set(d.id, { rol: data.rol, activo: data.activo });
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'email_roles');
    }
  }

  const allUsers = Array.from(mergedByEmail.values());
  const authRepairOps: BatchWriteOp[] = [];
  let syncedUsersCount = 0;

  for (const u of allUsers) {
    const safeId = sanitizeDocId(u.id);
    const key = emailToKey(u.email);
    const normalizedRol = normalizeRole(u.rol);
    const desiredActivo = isPrimaryAdminEmail(u.email) ? true : Boolean(u.activo);

    const existingUsr = serverUsuariosById.get(safeId);
    const needsUsrWrite =
      !actorIsPrimary ||
      !existingUsr ||
      (existingUsr.email || '').trim().toLowerCase() !== u.email ||
      existingUsr.rol !== normalizedRol ||
      Boolean(existingUsr.activo) !== desiredActivo;

    if (needsUsrWrite) {
      authRepairOps.push({
        type: 'set',
        col: 'usuarios_autorizados',
        id: safeId,
        data: toUsuarioDoc({ ...u, rol: normalizedRol, activo: desiredActivo }),
      });
    }

    const existingRole = serverRolesByKey.get(key);
    const needsRoleWrite =
      !actorIsPrimary ||
      !existingRole ||
      existingRole.rol !== normalizedRol ||
      Boolean(existingRole.activo) !== desiredActivo;

    if (needsRoleWrite) {
      authRepairOps.push({
        type: 'set',
        col: 'email_roles',
        id: key,
        data: {
          rol: normalizedRol,
          activo: desiredActivo,
          updatedAt: serverTimestamp(),
        },
      });
      syncedUsersCount++;
    }
  }

  if (authRepairOps.length > 0) {
    await commitInChunks(authRepairOps);
  }

  const allowedEmails = await resolveTargetAllowedEmails(allUsers, actorIsPrimary);
  const propResult = await propagateAllowedEmailsResilient(allowedEmails, actor);

  return {
    syncedUsersCount,
    propagatedDocsCount: propResult.updatedCount,
    failedPaths: propResult.failedPaths,
  };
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
  currentAllowedEmails: string[],
  skipConflictCheck = false
): Promise<{ ok: true; updatedMetas: Record<string, ServerDocMeta> } | { ok: false; conflict: SyncConflictInfo }> {
  if (!skipConflictCheck && op.checkConflictPaths.length > 0) {
    const conflict = await checkRemoteConflicts(op.checkConflictPaths, op.baseVersions);
    if (conflict) {
      return { ok: false, conflict };
    }
  }

  const allowed = currentAllowedEmails.length > 0 ? currentAllowedEmails : op.allowedEmailsSnapshot;
  const payload = op.payload;

  switch (payload.kind) {
    case 'produccion_save':
      if (payload.gasto) {
        await fsSaveProduccionAndGasto(payload.lote, payload.gasto, allowed);
      } else {
        await fsSetEntity('produccion', payload.lote, allowed);
      }
      break;
    case 'produccion_delete':
      await fsDeleteProduccionAndGastos(payload.loteId, payload.linkedGastoIds);
      break;
    case 'produccion_annul':
      await fsAnnulProduccionAndGasto(payload.lote, payload.gasto, allowed);
      break;
    case 'venta_create':
      await fsSaveVentaAndNextVale(payload.venta, payload.nextSiguienteVale, allowed, op.actorEmail);
      break;
    case 'entity_set':
      await fsSetEntity(payload.col, payload.entity, allowed);
      break;
    case 'entity_delete':
      await fsDeleteEntity(payload.col, payload.entityId);
      break;
    case 'reparto_pagar':
      await fsSaveRepartoPagado(payload.reparto, payload.gastos, allowed);
      break;
    case 'reparto_deshacer':
      await fsDeshacerRepartoPagado(
        payload.reparto,
        payload.annulledGastos || [],
        payload.linkedGastoIds || [],
        allowed
      );
      break;
    case 'reparto_reglas':
      await fsSaveReglasReparto(payload.meta, payload.updatedRepartos, allowed, op.actorEmail);
      break;
    case 'cliente_save_refs':
      await fsSaveClienteAndRefs(payload.cliente, payload.updatedVentas, payload.updatedFacturas, allowed);
      break;
    case 'config_meta_save':
      await fsSaveConfigMeta(payload.meta, allowed, op.actorEmail);
      break;
    case 'config_caja_save':
      await fsSaveConfigCaja(payload.caja, allowed, op.actorEmail);
      break;
    case 'justificacion_replace':
      for (const rid of payload.replacedIds) {
        await fsDeleteEntity('justificaciones', rid);
      }
      await fsSetEntity('justificaciones', payload.newJust, allowed);
      break;
    case 'usuario_sync':
      await fsSaveUsuarioAndSyncAllowedEmails(
        payload.action,
        payload.usuario,
        payload.nextUsuariosList,
        op.actorEmail
      );
      break;
  }

  // Refresh server timestamps for touched non-deleted paths
  const updatedMetas: Record<string, ServerDocMeta> = {};
  if (payload.kind !== 'produccion_delete' && payload.kind !== 'entity_delete') {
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
