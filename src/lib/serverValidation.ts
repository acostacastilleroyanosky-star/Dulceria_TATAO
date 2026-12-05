import { AppData } from '../types';
import { verifyDatasetIntegrity } from './dataIntegrity';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isBoundedString(value: unknown, minLen: number, maxLen: number): value is string {
  return typeof value === 'string' && value.length >= minLen && value.length <= maxLen;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0;
}

export function validateAppDataPayload(
  raw: unknown
): { ok: true; data: AppData } | { ok: false; error: string } {
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'El payload appData debe ser un objeto válido.' };
  }

  // 1. Validate meta
  if (!isPlainObject(raw.meta)) {
    return { ok: false, error: 'Falta la sección meta o tiene formato inválido.' };
  }
  const meta = raw.meta;
  if (!isFiniteNumber(meta.siguienteVale) || meta.siguienteVale < 1) {
    return { ok: false, error: 'meta.siguienteVale debe ser un número mayor o igual a 1.' };
  }
  if (
    !isPlainObject(meta.periodo) ||
    !isBoundedString(meta.periodo.desde, 1, 20) ||
    !isBoundedString(meta.periodo.hasta, 1, 20)
  ) {
    return { ok: false, error: 'meta.periodo debe incluir fechas válidas desde/hasta.' };
  }
  if (!isPlainObject(meta.pagoPorDulceTrabajador)) {
    return { ok: false, error: 'meta.pagoPorDulceTrabajador debe ser un objeto válido.' };
  }
  for (const [k, v] of Object.entries(meta.pagoPorDulceTrabajador)) {
    if (!isBoundedString(k, 1, 120) || !isNonNegNumber(v)) {
      return { ok: false, error: `Tarifa inválida en meta.pagoPorDulceTrabajador para "${k}".` };
    }
  }
  if (!Array.isArray(meta.gananciaPorUnidad) || meta.gananciaPorUnidad.length > 500) {
    return { ok: false, error: 'meta.gananciaPorUnidad debe ser un arreglo válido.' };
  }
  if (
    !isPlainObject(meta.reparto) ||
    !isFiniteNumber(meta.reparto.fondoPct) ||
    meta.reparto.fondoPct < 0 ||
    meta.reparto.fondoPct > 1 ||
    !isFiniteNumber(meta.reparto.administradorPct) ||
    meta.reparto.administradorPct < 0 ||
    meta.reparto.administradorPct > 1 ||
    !Array.isArray(meta.reparto.duenos) ||
    meta.reparto.duenos.length > 10
  ) {
    return { ok: false, error: 'meta.reparto contiene porcentajes o dueños inválidos.' };
  }
  if (meta.datosVersion !== undefined && !isBoundedString(meta.datosVersion, 0, 40)) {
    return { ok: false, error: 'meta.datosVersion tiene formato inválido.' };
  }
  if (meta.ultimaActualizacion !== undefined && !isBoundedString(meta.ultimaActualizacion, 0, 40)) {
    return { ok: false, error: 'meta.ultimaActualizacion tiene formato inválido.' };
  }
  if (meta.fuenteOficial !== undefined && !isBoundedString(meta.fuenteOficial, 0, 120)) {
    return { ok: false, error: 'meta.fuenteOficial tiene formato inválido.' };
  }
  if (
    meta.historialImportaciones !== undefined &&
    (!Array.isArray(meta.historialImportaciones) || meta.historialImportaciones.length > 25)
  ) {
    return { ok: false, error: 'meta.historialImportaciones excede el límite permitido.' };
  }

  // 2. Validate caja
  if (
    !isPlainObject(raw.caja) ||
    !isFiniteNumber(raw.caja.saldoInicial) ||
    !isBoundedString(raw.caja.fechaInicio, 1, 20)
  ) {
    return { ok: false, error: 'La configuración de caja es inválida.' };
  }

  // 3. Validate required collections
  const requiredArrays = [
    'repartos',
    'clientes',
    'productos',
    'produccion',
    'ventas',
    'gastos',
    'almacen',
  ] as const;

  for (const key of requiredArrays) {
    if (!Array.isArray(raw[key])) {
      return { ok: false, error: `La colección "${key}" debe ser un arreglo.` };
    }
    if ((raw[key] as unknown[]).length > 10000) {
      return { ok: false, error: `La colección "${key}" excede el límite permitido.` };
    }
  }

  const optionalArrays = [
    'facturas',
    'justificaciones',
    'recetas',
    'usuariosAutorizados',
  ] as const;
  for (const key of optionalArrays) {
    if (raw[key] !== undefined && (!Array.isArray(raw[key]) || (raw[key] as unknown[]).length > 5000)) {
      return { ok: false, error: `La colección "${key}" tiene formato inválido.` };
    }
  }

  for (const r of raw.repartos as unknown[]) {
    if (
      !isPlainObject(r) ||
      !isBoundedString(r.id, 1, 128) ||
      !isBoundedString(r.desde, 1, 20) ||
      !isBoundedString(r.hasta, 1, 20) ||
      !isFiniteNumber(r.ganancia) ||
      !isFiniteNumber(r.administrador) ||
      !isFiniteNumber(r.tatao) ||
      !isFiniteNumber(r.carlos) ||
      (r.estado !== 'Pagado' && r.estado !== 'Pendiente')
    ) {
      return { ok: false, error: 'Registro inválido en repartos.' };
    }
  }

  for (const c of raw.clientes as unknown[]) {
    if (
      !isPlainObject(c) ||
      !isBoundedString(c.id, 1, 128) ||
      !isBoundedString(c.nombre, 1, 150) ||
      (c.telefono !== undefined && !isBoundedString(c.telefono, 0, 50))
    ) {
      return { ok: false, error: 'Registro inválido en clientes.' };
    }
  }

  for (const p of raw.productos as unknown[]) {
    if (
      !isPlainObject(p) ||
      !isBoundedString(p.id, 1, 128) ||
      !isBoundedString(p.nombre, 1, 120) ||
      !isNonNegNumber(p.precioVigente) ||
      !Array.isArray(p.historicoPrecios)
    ) {
      return { ok: false, error: 'Registro inválido en productos.' };
    }
  }

  for (const l of raw.produccion as unknown[]) {
    if (
      !isPlainObject(l) ||
      !isBoundedString(l.id, 1, 128) ||
      !isBoundedString(l.fecha, 1, 20) ||
      !isBoundedString(l.producto, 1, 120) ||
      !isNonNegNumber(l.cantidad) ||
      !isNonNegNumber(l.merma) ||
      !isNonNegNumber(l.costo)
    ) {
      return { ok: false, error: 'Registro inválido en producción.' };
    }
  }

  for (const v of raw.ventas as unknown[]) {
    if (
      !isPlainObject(v) ||
      !isBoundedString(v.id, 1, 128) ||
      !isBoundedString(v.vale, 1, 40) ||
      !isBoundedString(v.fecha, 1, 20) ||
      !isBoundedString(v.cliente, 1, 150) ||
      !Array.isArray(v.lineas) ||
      v.lineas.length < 1 ||
      !isNonNegNumber(v.importeTotal)
    ) {
      return { ok: false, error: 'Registro inválido en ventas.' };
    }
  }

  for (const g of raw.gastos as unknown[]) {
    if (
      !isPlainObject(g) ||
      !isBoundedString(g.id, 1, 128) ||
      !isBoundedString(g.fecha, 1, 20) ||
      !isBoundedString(g.categoria, 1, 50) ||
      !isBoundedString(g.concepto, 0, 250) ||
      !isNonNegNumber(g.importe) ||
      !isBoundedString(g.formaPago, 1, 40)
    ) {
      return { ok: false, error: 'Registro inválido en gastos.' };
    }
  }

  for (const a of raw.almacen as unknown[]) {
    if (
      !isPlainObject(a) ||
      !isBoundedString(a.id, 1, 128) ||
      !isBoundedString(a.producto, 1, 150) ||
      !isNonNegNumber(a.existencia) ||
      !isNonNegNumber(a.precio ?? 0) ||
      !Array.isArray(a.movimientos)
    ) {
      return { ok: false, error: 'Registro inválido en almacén.' };
    }
  }

  for (const rec of (raw.recetas as unknown[]) || []) {
    if (
      !isPlainObject(rec) ||
      !isBoundedString(rec.id, 1, 128) ||
      !isBoundedString(rec.nombre, 1, 150) ||
      !Array.isArray(rec.ingredientes) ||
      !isNonNegNumber(rec.costoTotal)
    ) {
      return { ok: false, error: 'Registro inválido en recetas.' };
    }
  }

  for (const u of (raw.usuariosAutorizados as unknown[]) || []) {
    if (
      !isPlainObject(u) ||
      !isBoundedString(u.id, 1, 128) ||
      !isBoundedString(u.email, 3, 150) ||
      (u.rol !== 'Administrador' && u.rol !== 'Operador' && u.rol !== 'Lector')
    ) {
      return { ok: false, error: 'Registro inválido en usuariosAutorizados.' };
    }
  }

  for (const f of (raw.facturas as unknown[]) || []) {
    if (
      !isPlainObject(f) ||
      !isBoundedString(f.id, 1, 128) ||
      !isBoundedString(f.numero, 1, 40) ||
      !isBoundedString(f.cliente, 1, 150) ||
      !isBoundedString(f.fecha, 1, 20) ||
      !isNonNegNumber(f.importeTotal)
    ) {
      return { ok: false, error: 'Registro inválido en facturas.' };
    }
  }

  for (const j of (raw.justificaciones as unknown[]) || []) {
    if (
      !isPlainObject(j) ||
      !isBoundedString(j.id, 1, 128) ||
      !isBoundedString(j.fecha, 1, 20) ||
      !isBoundedString(j.nota, 1, 1000)
    ) {
      return { ok: false, error: 'Registro inválido en justificaciones.' };
    }
  }

  const typedData = raw as unknown as AppData;
  const integrity = verifyDatasetIntegrity(typedData);
  if (!integrity.valid) {
    return {
      ok: false,
      error: `Error de integridad de identificadores: ${integrity.errors.slice(0, 3).join(' ')}`,
    };
  }

  return { ok: true, data: typedData };
}

export function validateReportRequestPayload(
  body: unknown
):
  | { ok: true; prompt: string; filtros: Record<string, unknown> | null; contextData: Record<string, unknown> }
  | { ok: false; error: string } {
  if (!isPlainObject(body)) {
    return { ok: false, error: 'El cuerpo de la solicitud debe ser un objeto JSON.' };
  }
  const { prompt, filtros, contextData } = body;
  if (!isBoundedString(prompt, 1, 4000) || !prompt.trim()) {
    return { ok: false, error: 'Debe describir el reporte que desea generar (máximo 4000 caracteres).' };
  }
  if (filtros !== undefined && filtros !== null && !isPlainObject(filtros)) {
    return { ok: false, error: 'El parámetro filtros debe ser un objeto.' };
  }
  if (contextData !== undefined && contextData !== null && !isPlainObject(contextData)) {
    return { ok: false, error: 'El parámetro contextData debe ser un objeto.' };
  }
  const serializedSize = JSON.stringify(contextData || {}).length;
  if (serializedSize > 500_000) {
    return { ok: false, error: 'El contexto del reporte excede el tamaño máximo permitido.' };
  }
  return {
    ok: true,
    prompt: prompt.trim(),
    filtros: (filtros as Record<string, unknown> | null | undefined) ?? null,
    contextData: (contextData as Record<string, unknown> | undefined) ?? {},
  };
}

export function sanitizeLogText(value: unknown, maxLen: number): string {
  const raw = typeof value === 'string' ? value : value == null ? '' : String(value);
  return raw
    .replace(/[\r\n\t\x00-\x1f\x7f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validateAuditLogPayload(
  body: unknown
):
  | {
      ok: true;
      accion: string;
      modulo: string;
      descripcion: string;
      detalles: string;
    }
  | { ok: false; error: string } {
  if (!isPlainObject(body)) {
    return { ok: false, error: 'El evento de auditoría debe ser un objeto JSON válido.' };
  }

  const accion = sanitizeLogText(body.accion || 'Operación', 50);
  const modulo = sanitizeLogText(body.modulo || 'General', 50);
  const descripcion = sanitizeLogText(body.descripcion || '', 300);
  const detalles = body.detalles !== undefined && body.detalles !== null ? sanitizeLogText(body.detalles, 500) : '';

  if (!accion || !modulo) {
    return { ok: false, error: 'Los campos accion y modulo son obligatorios.' };
  }
  if (!descripcion) {
    return { ok: false, error: 'El campo descripcion es obligatorio para registrar auditoría.' };
  }

  return { ok: true, accion, modulo, descripcion, detalles };
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
}

export function createRateLimiter({ windowMs, maxRequests }: RateLimiterOptions) {
  const buckets = new Map<string, number[]>();

  return {
    consume(key: string, nowMs = Date.now()): {
      allowed: boolean;
      remaining: number;
      retryAfterSeconds: number;
    } {
      const safeKey = String(key || 'anonymous').slice(0, 180);
      const cutoff = nowMs - windowMs;
      const existing = (buckets.get(safeKey) || []).filter((ts) => ts > cutoff);

      if (existing.length >= maxRequests) {
        const oldest = existing[0] || nowMs;
        const retryAfterMs = Math.max(1000, windowMs - (nowMs - oldest));
        buckets.set(safeKey, existing);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      existing.push(nowMs);
      buckets.set(safeKey, existing);

      // Periodic bound cleanup to prevent unbounded map growth
      if (buckets.size > 5000) {
        for (const [k, list] of buckets.entries()) {
          const fresh = list.filter((ts) => ts > cutoff);
          if (fresh.length === 0) buckets.delete(k);
          else buckets.set(k, fresh);
        }
      }

      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.length),
        retryAfterSeconds: 0,
      };
    },
    reset() {
      buckets.clear();
    },
  };
}

