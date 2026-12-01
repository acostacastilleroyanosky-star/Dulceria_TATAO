import { AppData, GastoItem, ProduccionLote, CollectionRecordDiff, PuntoRestauracionSnapshot } from '../types';
import { getPagoPorDulce } from './calculations';

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

let idSequenceCounter = 0;

/**
 * Generates a collision-free, Firestore-safe identifier matching ^[a-zA-Z0-9_-]{1,128}$.
 */
export function generateUniqueId(prefix = 'id'): string {
  const cleanPrefix = String(prefix || 'id')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 32) || 'id';

  const cryptoObj = typeof globalThis !== 'undefined' ? (globalThis as { crypto?: Crypto }).crypto : undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `${cleanPrefix}-${cryptoObj.randomUUID()}`.slice(0, 128);
  }

  idSequenceCounter = (idSequenceCounter + 1) % 1000000;
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}-${Date.now()}-${idSequenceCounter}-${rand}`.slice(0, 128);
}

export function isValidEntityId(id: unknown): id is string {
  return typeof id === 'string' && SAFE_ID_REGEX.test(id);
}

function slugifyIdPart(val: string): string {
  const normalized = String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
  return normalized || 'item';
}

function allocateUniqueId(base: string, used: Set<string>, suffixHint?: string): string {
  const safeBase = (isValidEntityId(base) ? base : sanitizeForId(base)).slice(0, 110) || 'doc';
  if (!used.has(safeBase)) {
    used.add(safeBase);
    return safeBase;
  }

  if (suffixHint) {
    const slug = slugifyIdPart(suffixHint);
    const withHint = `${safeBase.slice(0, 96)}-${slug}`;
    if (!used.has(withHint)) {
      used.add(withHint);
      return withHint;
    }
    let idx = 2;
    while (used.has(`${withHint.slice(0, 116)}-${idx}`)) idx++;
    const candidate = `${withHint.slice(0, 116)}-${idx}`;
    used.add(candidate);
    return candidate;
  }

  let seq = 2;
  while (used.has(`${safeBase.slice(0, 116)}-${seq}`)) seq++;
  const candidate = `${safeBase.slice(0, 116)}-${seq}`;
  used.add(candidate);
  return candidate;
}

function sanitizeForId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
  return cleaned || generateUniqueId('doc');
}

export function isProductionSalaryGasto(g: Partial<GastoItem> | null | undefined): boolean {
  if (!g) return false;
  if (g.generadoPor === 'Producción') return true;
  if (g.loteId) return true;
  if (
    g.categoria === 'Salarios' &&
    typeof g.concepto === 'string' &&
    /^Salario\s+/i.test(g.concepto) &&
    !['Salario Administrador', 'Salario Tatao', 'Salario Carlos'].includes(g.concepto.trim())
  ) {
    return true;
  }
  return false;
}

function extractProductFromSalaryConcept(concepto: string): string | null {
  const match = /^Salario\s+(.+)$/i.exec((concepto || '').trim());
  return match ? match[1].trim() : null;
}

export interface IntegrityRepairReport {
  repairedProduccionIds: Array<{ index: number; oldId: string; newId: string; fecha: string; producto: string }>;
  repairedGastoIds: Array<{ index: number; oldId: string; newId: string; fecha: string; concepto: string }>;
  relinkedGastoLotes: Array<{
    gastoId: string;
    oldLoteId: string | undefined;
    newLoteId: string;
    fecha: string;
    concepto: string;
  }>;
  deduplicatedOtherCollections: Array<{ collection: string; oldId: string; newId: string }>;
  orphanSalaryGastos: Array<{ id: string; fecha: string; concepto: string; loteId?: string }>;
  unlinkedProduccionLotes: Array<{ id: string; fecha: string; producto: string }>;
}

/**
 * Repairs duplicate IDs across collections and restores unambiguous 1-to-1
 * links between production batches (ProduccionLote) and salary expenses (GastoItem).
 * Idempotent and preserves existing valid IDs whenever possible.
 */
export function repairDatasetIntegrity(input: AppData): {
  data: AppData;
  report: IntegrityRepairReport;
} {
  const report: IntegrityRepairReport = {
    repairedProduccionIds: [],
    repairedGastoIds: [],
    relinkedGastoLotes: [],
    deduplicatedOtherCollections: [],
    orphanSalaryGastos: [],
    unlinkedProduccionLotes: [],
  };

  // Clone top-level collections shallowly so we never mutate callers in-place
  const rawProduccion = Array.isArray(input.produccion) ? input.produccion.map((p) => ({ ...p })) : [];
  const rawGastos = Array.isArray(input.gastos) ? input.gastos.map((g) => ({ ...g })) : [];

  // 1. Deduplicate Produccion IDs while keeping valid existing links intact
  const prodIdCounts = new Map<string, number>();
  for (const p of rawProduccion) {
    if (isValidEntityId(p.id)) {
      prodIdCounts.set(p.id, (prodIdCounts.get(p.id) || 0) + 1);
    }
  }

  // If multiple lotes share an ID, prefer keeping the original ID on the lote whose (fecha, producto)
  // already matches any gasto pointing to that loteId (if any) so fewer references need rewriting.
  const prodSalaryConceptByLoteId = new Map<string, Set<string>>();
  for (const g of rawGastos) {
    if (g.loteId && isProductionSalaryGasto(g)) {
      const prodName = extractProductFromSalaryConcept(g.concepto);
      if (prodName) {
        if (!prodSalaryConceptByLoteId.has(g.loteId)) {
          prodSalaryConceptByLoteId.set(g.loteId, new Set());
        }
        prodSalaryConceptByLoteId.get(g.loteId)!.add(`${g.fecha}|${prodName.toLowerCase()}`);
      }
    }
  }

  const usedProdIds = new Set<string>();
  // Pre-reserve unique, valid IDs so reassigned duplicate IDs can never collide with later existing IDs
  for (const p of rawProduccion) {
    if (isValidEntityId(p.id) && prodIdCounts.get(p.id) === 1) {
      usedProdIds.add(p.id);
    }
  }

  // Track which collided ID already kept its original ID
  const keptCollidedOrigId = new Set<string>();
  const repairedProduccion: ProduccionLote[] = rawProduccion.map((p, idx) => {
    const oldId = p.id || '';
    const valid = isValidEntityId(oldId);
    const count = valid ? prodIdCounts.get(oldId) || 0 : 0;

    if (valid && count === 1) {
      return p;
    }

    if (valid && count > 1 && !keptCollidedOrigId.has(oldId)) {
      // Reserve original ID for the first matching item in the group
      keptCollidedOrigId.add(oldId);
      usedProdIds.add(oldId);
      return p;
    }

    const base = valid ? oldId : `lote-${p.fecha || 'sin-fecha'}`;
    const newId = allocateUniqueId(base, usedProdIds, p.producto || 'lote');
    report.repairedProduccionIds.push({
      index: idx,
      oldId,
      newId,
      fecha: p.fecha,
      producto: p.producto,
    });
    return { ...p, id: newId };
  });

  // 2. Restore 1-to-1 linking between salary gastos and repaired ProduccionLote records
  const prodById = new Map<string, ProduccionLote>();
  for (const p of repairedProduccion) {
    prodById.set(p.id, p);
  }

  const claimedLoteIds = new Set<string>();
  const gastoLinkedLote = new Map<number, ProduccionLote>();

  // Pass 2A: Keep exact valid 1-to-1 links (non-collided loteId with matching fecha & producto)
  rawGastos.forEach((g, idx) => {
    if (!isProductionSalaryGasto(g)) return;
    const conceptProd = extractProductFromSalaryConcept(g.concepto || '');
    if (g.loteId && prodById.has(g.loteId) && !claimedLoteIds.has(g.loteId)) {
      const candidate = prodById.get(g.loteId)!;
      const fechaMatches = candidate.fecha === g.fecha;
      const prodMatches =
        !conceptProd || candidate.producto.trim().toLowerCase() === conceptProd.trim().toLowerCase();
      // Only lock in Pass 2A if this original loteId didn't collide across multiple gastos
      const gastosSharingThisLoteId = rawGastos.filter((other) => other.loteId === g.loteId).length;
      if (fechaMatches && prodMatches && gastosSharingThisLoteId === 1) {
        claimedLoteIds.add(candidate.id);
        gastoLinkedLote.set(idx, candidate);
      }
    }
  });

  // Pass 2B: Match remaining salary gastos by (fecha, producto) and expected salary
  rawGastos.forEach((g, idx) => {
    if (!isProductionSalaryGasto(g) || gastoLinkedLote.has(idx)) return;
    const conceptProd = extractProductFromSalaryConcept(g.concepto || '');

    const candidates = repairedProduccion.filter((l) => {
      if (claimedLoteIds.has(l.id)) return false;
      if (l.fecha !== g.fecha) return false;
      if (conceptProd) {
        return l.producto.trim().toLowerCase() === conceptProd.trim().toLowerCase();
      }
      return true;
    });

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const aExactLote = a.id === g.loteId ? 1 : 0;
        const bExactLote = b.id === g.loteId ? 1 : 0;
        if (aExactLote !== bExactLote) return bExactLote - aExactLote;

        const aRate = getPagoPorDulce(a.producto, input.meta);
        const bRate = getPagoPorDulce(b.producto, input.meta);
        const aDiff = Math.abs(a.cantidad * aRate - g.importe);
        const bDiff = Math.abs(b.cantidad * bRate - g.importe);
        return aDiff - bDiff;
      });

      const chosen = candidates[0];
      claimedLoteIds.add(chosen.id);
      gastoLinkedLote.set(idx, chosen);
    } else if (g.loteId && prodById.has(g.loteId) && !claimedLoteIds.has(g.loteId)) {
      const candidate = prodById.get(g.loteId)!;
      if (candidate.fecha === g.fecha) {
        claimedLoteIds.add(candidate.id);
        gastoLinkedLote.set(idx, candidate);
      }
    }
  });

  for (const p of repairedProduccion) {
    if (!claimedLoteIds.has(p.id)) {
      report.unlinkedProduccionLotes.push({ id: p.id, fecha: p.fecha, producto: p.producto });
    }
  }

  // 3. Assign unique Gasto IDs and preserve/repair loteId & generadoPor
  const usedGastoIds = new Set<string>();
  const gastoIdCounts = new Map<string, number>();
  for (const g of rawGastos) {
    if (isValidEntityId(g.id)) {
      gastoIdCounts.set(g.id, (gastoIdCounts.get(g.id) || 0) + 1);
    }
  }

  // Reserve IDs of gastos whose ID is valid, unique, and NOT about to be regenerated
  rawGastos.forEach((g, idx) => {
    const matchedLote = gastoLinkedLote.get(idx);
    if (!isValidEntityId(g.id) || gastoIdCounts.get(g.id) !== 1) return;
    if (matchedLote && g.loteId !== matchedLote.id) return;
    usedGastoIds.add(g.id);
  });

  const keptDuplicateGastoId = new Set<string>();
  const repairedGastos: GastoItem[] = rawGastos.map((g, idx) => {
    const oldId = g.id || '';
    const oldLoteId = g.loteId;
    const matchedLote = gastoLinkedLote.get(idx);

    if (matchedLote) {
      const expectedCanonicalId = `gst-prod-${matchedLote.id}`;
      let newId: string;
      const isValidUniqueAndUnchanged =
        isValidEntityId(oldId) &&
        gastoIdCounts.get(oldId) === 1 &&
        oldLoteId === matchedLote.id;

      if (isValidUniqueAndUnchanged) {
        newId = oldId;
      } else if (oldLoteId === matchedLote.id && isValidEntityId(oldId) && !keptDuplicateGastoId.has(oldId)) {
        keptDuplicateGastoId.add(oldId);
        usedGastoIds.add(oldId);
        newId = oldId;
      } else {
        newId = allocateUniqueId(expectedCanonicalId, usedGastoIds);
      }

      if (oldLoteId !== matchedLote.id) {
        report.relinkedGastoLotes.push({
          gastoId: newId,
          oldLoteId,
          newLoteId: matchedLote.id,
          fecha: g.fecha,
          concepto: g.concepto,
        });
      }
      if (oldId !== newId) {
        report.repairedGastoIds.push({
          index: idx,
          oldId,
          newId,
          fecha: g.fecha,
          concepto: g.concepto,
        });
      }

      return {
        ...g,
        id: newId,
        loteId: matchedLote.id,
        generadoPor: 'Producción',
        tipoSalario: g.tipoSalario || 'Trabajadores',
      };
    }

    if (isProductionSalaryGasto(g)) {
      report.orphanSalaryGastos.push({
        id: oldId,
        fecha: g.fecha,
        concepto: g.concepto,
        loteId: oldLoteId,
      });
    }

    const valid = isValidEntityId(oldId);
    const count = valid ? gastoIdCounts.get(oldId) || 0 : 0;
    if (valid && count === 1) {
      return g;
    }
    if (valid && count > 1 && !keptDuplicateGastoId.has(oldId)) {
      keptDuplicateGastoId.add(oldId);
      usedGastoIds.add(oldId);
      return g;
    }

    const newId = allocateUniqueId(valid ? oldId : `gst-${g.fecha || 'sin-fecha'}`, usedGastoIds);
    report.repairedGastoIds.push({
      index: idx,
      oldId,
      newId,
      fecha: g.fecha,
      concepto: g.concepto,
    });
    return { ...g, id: newId };
  });

  // 4. Ensure unique IDs across all other collections
  const dedupeCollection = <T extends { id: string }>(
    colName: string,
    items: T[] | undefined,
    fallbackPrefix: string
  ): T[] => {
    if (!Array.isArray(items)) return [];
    const counts = new Map<string, number>();
    for (const item of items) {
      if (isValidEntityId(item?.id)) {
        counts.set(item.id, (counts.get(item.id) || 0) + 1);
      }
    }
    const used = new Set<string>();
    for (const item of items) {
      if (isValidEntityId(item?.id) && counts.get(item.id) === 1) {
        used.add(item.id);
      }
    }
    const keptDup = new Set<string>();
    return items.map((item) => {
      const oldId = item?.id || '';
      const valid = isValidEntityId(oldId);
      const count = valid ? counts.get(oldId) || 0 : 0;
      if (valid && count === 1) {
        return item;
      }
      if (valid && count > 1 && !keptDup.has(oldId)) {
        keptDup.add(oldId);
        used.add(oldId);
        return item;
      }
      const newId = allocateUniqueId(oldId ? sanitizeForId(oldId) : fallbackPrefix, used);
      report.deduplicatedOtherCollections.push({ collection: colName, oldId, newId });
      return { ...item, id: newId };
    });
  };

  const repairedAlmacen = dedupeCollection('almacen', input.almacen, 'alm').map((item) => ({
    ...item,
    movimientos: dedupeCollection(`almacen[${item.id}].movimientos`, item.movimientos, 'mov'),
  }));

  const repairedData: AppData = {
    ...input,
    repartos: dedupeCollection('repartos', input.repartos, 'rep'),
    clientes: dedupeCollection('clientes', input.clientes, 'cli'),
    productos: dedupeCollection('productos', input.productos, 'prod'),
    produccion: repairedProduccion,
    ventas: dedupeCollection('ventas', input.ventas, 'vnt'),
    gastos: repairedGastos,
    almacen: repairedAlmacen,
    facturas: dedupeCollection('facturas', input.facturas, 'fac'),
    justificaciones: dedupeCollection('justificaciones', input.justificaciones, 'just'),
    recetas: dedupeCollection('recetas', input.recetas, 'rec'),
    usuariosAutorizados: dedupeCollection('usuariosAutorizados', input.usuariosAutorizados, 'usr'),
  };

  return { data: repairedData, report };
}

export interface IntegrityVerificationResult {
  valid: boolean;
  errors: string[];
  stats: {
    produccionCount: number;
    gastosCount: number;
    linkedSalaryGastosCount: number;
    duplicateIdCollections: string[];
  };
}

/**
 * Verifies zero duplicate IDs across all collections and strict 1-to-1 integrity
 * between production batches and production-generated salary expenses.
 */
export function verifyDatasetIntegrity(data: AppData): IntegrityVerificationResult {
  const errors: string[] = [];
  const duplicateIdCollections: string[] = [];

  const checkCollection = (name: string, items: Array<{ id?: unknown }> | undefined) => {
    if (!Array.isArray(items)) return;
    const seen = new Set<string>();
    const dups = new Set<string>();
    let invalidCount = 0;

    for (const item of items) {
      const id = item?.id;
      if (!isValidEntityId(id)) {
        invalidCount++;
        continue;
      }
      if (seen.has(id)) {
        dups.add(id);
      } else {
        seen.add(id);
      }
    }

    if (invalidCount > 0) {
      errors.push(`La colección "${name}" tiene ${invalidCount} registro(s) con identificador vacío o inválido.`);
    }
    if (dups.size > 0) {
      duplicateIdCollections.push(name);
      errors.push(
        `La colección "${name}" tiene ${dups.size} identificador(es) duplicado(s): ${Array.from(dups).slice(0, 5).join(', ')}.`
      );
    }
  };

  checkCollection('repartos', data.repartos);
  checkCollection('clientes', data.clientes);
  checkCollection('productos', data.productos);
  checkCollection('produccion', data.produccion);
  checkCollection('ventas', data.ventas);
  checkCollection('gastos', data.gastos);
  checkCollection('almacen', data.almacen);
  checkCollection('facturas', data.facturas);
  checkCollection('justificaciones', data.justificaciones);
  checkCollection('recetas', data.recetas);
  checkCollection('usuariosAutorizados', data.usuariosAutorizados);

  for (const a of data.almacen || []) {
    checkCollection(`almacen[${a.id}].movimientos`, a.movimientos);
  }

  // Verify 1-to-1 relationship between produccion batches and production salary gastos
  const prodById = new Map<string, ProduccionLote>();
  for (const p of data.produccion || []) {
    if (p.id) prodById.set(p.id, p);
  }

  const gastosPerLoteId = new Map<string, GastoItem[]>();
  let linkedSalaryGastosCount = 0;

  for (const g of data.gastos || []) {
    if (!isProductionSalaryGasto(g)) continue;

    if (!g.loteId) {
      errors.push(`El salario "${g.concepto}" (${g.fecha}, ID: ${g.id}) no conserva referencia loteId.`);
      continue;
    }

    const lote = prodById.get(g.loteId);
    if (!lote) {
      errors.push(`El gasto salarial "${g.id}" apunta al lote inexistente "${g.loteId}".`);
      continue;
    }

    if (lote.fecha !== g.fecha) {
      errors.push(
        `El gasto salarial "${g.id}" (${g.fecha}) no coincide en fecha con su lote "${lote.id}" (${lote.fecha}).`
      );
    }

    const conceptProd = extractProductFromSalaryConcept(g.concepto || '');
    if (conceptProd && conceptProd.toLowerCase() !== lote.producto.trim().toLowerCase()) {
      errors.push(
        `El gasto salarial "${g.id}" (${g.concepto}) apunta al lote "${lote.id}" de otro producto (${lote.producto}).`
      );
    }

    if ((lote.estadoRegistro === 'Anulado') !== (g.estadoRegistro === 'Anulado')) {
      errors.push(
        `El estado de anulación entre el lote "${lote.id}" (${lote.estadoRegistro || 'Activo'}) y su gasto salarial "${g.id}" (${g.estadoRegistro || 'Activo'}) no coincide.`
      );
    }

    if (!gastosPerLoteId.has(g.loteId)) {
      gastosPerLoteId.set(g.loteId, []);
    }
    gastosPerLoteId.get(g.loteId)!.push(g);
    linkedSalaryGastosCount++;
  }

  for (const [loteId, list] of gastosPerLoteId.entries()) {
    if (list.length > 1) {
      errors.push(`El lote "${loteId}" está referenciado por ${list.length} gastos salariales simultáneos.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    stats: {
      produccionCount: (data.produccion || []).length,
      gastosCount: (data.gastos || []).length,
      linkedSalaryGastosCount,
      duplicateIdCollections,
    },
  };
}

export const SAFETY_BACKUP_STORAGE_KEY = 'dulceria_tatao_safety_restore_point';

export interface BackupWrapperMeta {
  version?: string;
  exportedAt?: string;
  source?: string;
  hashDatos?: string;
  integrityValid?: boolean;
}

export interface MissingCollectionDiff {
  collection: string;
  label: string;
  currentCount: number;
  incomingCount: number;
  missingCount: number;
  newCount: number;
  sampleMissing: string[];
}

export interface StructureValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  collectionsFound: string[];
  missingRequired: string[];
}

export interface VersionComparisonResult {
  archivoVersion: string;
  activaVersion: string;
  archivoExportadoEn: string | null;
  activaActualizadaEn: string | null;
  archivoHash: string;
  activaHash: string;
  esVersionAnterior: boolean;
  esMismaVersion: boolean;
}

export interface ImportAnalysisResult {
  ok: boolean;
  fileName?: string;
  fatalErrors: string[];
  warnings: string[];
  requiresExplicitConfirmation: boolean;
  metadata: {
    version: string;
    exportedAt: string | null;
    source: string;
    hashDatos: string;
    checksumMatch: boolean | null;
  };
  structureValidation: StructureValidationResult;
  versionComparison: VersionComparisonResult;
  detailedDiff: CollectionRecordDiff[];
  summaryDiff: {
    totalAgregados: number;
    totalModificados: number;
    totalSinCambios: number;
    totalOmitidos: number;
    totalActual: number;
    totalEntrante: number;
  };
  integrityBeforeRepair: IntegrityVerificationResult | null;
  unlinkedProduccionCount: number;
  unlinkedProduccionSamples: Array<{ id: string; fecha: string; producto: string }>;
  missingFromIncoming: MissingCollectionDiff[];
  dateComparison: {
    currentMaxFecha: string;
    incomingMaxFecha: string;
    incomingIsOlder: boolean;
  };
  counts: {
    current: { ventas: number; produccion: number; gastos: number; almacen: number; recetas: number; repartos: number };
    incoming: { ventas: number; produccion: number; gastos: number; almacen: number; recetas: number; repartos: number };
  };
  parsedData: Partial<AppData> | null;
}

/**
 * Validates the JSON schema and structure of a candidate backup dataset:
 * - Checks required sections: meta, caja, ventas, produccion, gastos.
 * - Checks presence and array type of records.
 * - Deep validates critical fields.
 */
export function validateBackupStructure(candidate: unknown): StructureValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const collectionsFound: string[] = [];
  const missingRequired: string[] = [];

  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return {
      valid: false,
      errors: ['El contenido no es un objeto JSON de respaldo válido.'],
      warnings: [],
      collectionsFound: [],
      missingRequired: ['meta', 'caja', 'ventas', 'produccion', 'gastos'],
    };
  }

  const obj = candidate as Record<string, unknown>;

  const requiredSections = ['meta', 'caja', 'ventas', 'produccion', 'gastos'] as const;
  for (const req of requiredSections) {
    if (obj[req] === undefined || obj[req] === null) {
      missingRequired.push(req);
      errors.push(`Falta la sección obligatoria "${req}" en el archivo.`);
    } else {
      collectionsFound.push(req);
    }
  }

  const optionalSections = [
    'almacen',
    'repartos',
    'clientes',
    'facturas',
    'recetas',
    'productos',
    'justificaciones',
    'usuariosAutorizados',
  ];
  for (const opt of optionalSections) {
    if (obj[opt] !== undefined && obj[opt] !== null) {
      collectionsFound.push(opt);
    }
  }

  // Deep checks on required sections
  if (obj.meta) {
    if (typeof obj.meta !== 'object' || Array.isArray(obj.meta)) {
      errors.push('La sección "meta" debe ser un objeto de configuración.');
    } else {
      const meta = obj.meta as Record<string, unknown>;
      if (!meta.periodo || typeof meta.periodo !== 'object') {
        warnings.push('La sección "meta" no contiene un objeto "periodo" válido; se aplicará período por defecto.');
      }
      if (!meta.pagoPorDulceTrabajador || typeof meta.pagoPorDulceTrabajador !== 'object') {
        warnings.push('La configuración de tarifas por dulce no está definida en "meta"; se aplicarán tarifas vigentes.');
      }
    }
  }

  if (obj.caja) {
    if (typeof obj.caja !== 'object' || Array.isArray(obj.caja)) {
      errors.push('La sección "caja" debe ser un objeto con saldoInicial.');
    } else {
      const caja = obj.caja as Record<string, unknown>;
      if (
        caja.saldoInicial === undefined ||
        (typeof caja.saldoInicial !== 'number' && isNaN(Number(caja.saldoInicial)))
      ) {
        errors.push('La sección "caja" debe incluir un valor numérico para "saldoInicial".');
      }
    }
  }

  if (obj.ventas !== undefined) {
    if (!Array.isArray(obj.ventas)) {
      errors.push('La sección "ventas" debe ser una lista (array) de vales.');
    } else {
      let invalidCount = 0;
      for (const v of obj.ventas) {
        if (!v || typeof v !== 'object' || Array.isArray(v)) invalidCount++;
      }
      if (invalidCount > 0) {
        errors.push(`La sección "ventas" contiene ${invalidCount} elemento(s) no válidos.`);
      }
    }
  }

  if (obj.produccion !== undefined) {
    if (!Array.isArray(obj.produccion)) {
      errors.push('La sección "produccion" debe ser una lista (array) de lotes.');
    } else {
      let invalidCount = 0;
      for (const p of obj.produccion) {
        if (!p || typeof p !== 'object' || Array.isArray(p)) invalidCount++;
      }
      if (invalidCount > 0) {
        errors.push(`La sección "produccion" contiene ${invalidCount} elemento(s) no válidos.`);
      }
    }
  }

  if (obj.gastos !== undefined) {
    if (!Array.isArray(obj.gastos)) {
      errors.push('La sección "gastos" debe ser una lista (array) de gastos.');
    } else {
      let invalidCount = 0;
      for (const g of obj.gastos) {
        if (!g || typeof g !== 'object' || Array.isArray(g)) invalidCount++;
      }
      if (invalidCount > 0) {
        errors.push(`La sección "gastos" contiene ${invalidCount} elemento(s) no válidos.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    collectionsFound,
    missingRequired,
  };
}

/**
 * Deterministic fast 64-bit hex fingerprint for traceability across imports/exports.
 */
export function computeDatasetFingerprint(data: Partial<AppData>): string {
  const parts = [
    (data.ventas || [])
      .map((v) => `${v.id}:${v.vale}:${v.fecha}:${v.importeTotal}${v.estadoRegistro === 'Anulado' ? ':Anulado' : ''}`)
      .sort()
      .join('|'),
    (data.produccion || [])
      .map((p) => `${p.id}:${p.fecha}:${p.producto}:${p.cantidad}${p.estadoRegistro === 'Anulado' ? ':Anulado' : ''}`)
      .sort()
      .join('|'),
    (data.gastos || [])
      .map((g) => `${g.id}:${g.fecha}:${g.importe}:${g.loteId || ''}${g.estadoRegistro === 'Anulado' ? ':Anulado' : ''}`)
      .sort()
      .join('|'),
    (data.repartos || []).map((r) => `${r.id}:${r.estado}:${r.fechaPago || ''}`).sort().join('|'),
    (data.almacen || []).map((a) => `${a.id}:${a.existencia}:${a.precio}`).sort().join('|'),
    (data.recetas || []).map((r) => `${r.id}:${r.costoTotal}`).sort().join('|'),
    String(data.meta?.siguienteVale ?? ''),
  ].join('||');

  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < parts.length; i++) {
    const ch = parts.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function extractBackupPayload(
  rawText: string,
  storageKey = 'dulceria_tatao_data_v2'
):
  | { ok: true; data: Partial<AppData>; wrapperMeta: BackupWrapperMeta; structure: StructureValidationResult }
  | { ok: false; error: string; structure?: StructureValidationResult } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'El archivo no es un JSON válido.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'El archivo JSON debe contener un objeto de respaldo.' };
  }

  const obj = parsed as Record<string, unknown>;
  const wrapperMeta: BackupWrapperMeta = {};

  if (obj.backupMeta && typeof obj.backupMeta === 'object' && !Array.isArray(obj.backupMeta)) {
    const bm = obj.backupMeta as Record<string, unknown>;
    if (typeof bm.version === 'string') wrapperMeta.version = bm.version;
    if (typeof bm.exportedAt === 'string') wrapperMeta.exportedAt = bm.exportedAt;
    if (typeof bm.source === 'string') wrapperMeta.source = bm.source;
    if (typeof bm.hashDatos === 'string') wrapperMeta.hashDatos = bm.hashDatos;
    if (typeof bm.integrityValid === 'boolean') wrapperMeta.integrityValid = bm.integrityValid;
  }

  let candidate: unknown = null;
  if (obj[storageKey] !== undefined) {
    if (typeof obj[storageKey] === 'string') {
      try {
        candidate = JSON.parse(obj[storageKey] as string);
      } catch {
        return { ok: false, error: `El contenido interno de "${storageKey}" no es JSON válido.` };
      }
    } else if (typeof obj[storageKey] === 'object') {
      candidate = obj[storageKey];
    }
  } else if (obj.data && typeof obj.data === 'object') {
    candidate = obj.data;
    if (!wrapperMeta.version && obj.version !== undefined) wrapperMeta.version = String(obj.version);
    if (!wrapperMeta.exportedAt && typeof obj.updatedAt === 'string') wrapperMeta.exportedAt = obj.updatedAt;
  } else if (obj.appData && typeof obj.appData === 'object') {
    candidate = obj.appData;
  } else if (obj.meta && (obj.ventas || obj.produccion)) {
    candidate = obj;
  }

  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return { ok: false, error: 'El archivo no tiene la estructura reconocida de Dulcería TATAO.' };
  }

  const structure = validateBackupStructure(candidate);
  if (!structure.valid) {
    return {
      ok: false,
      error: structure.errors[0] || 'El archivo contiene errores estructurales.',
      structure,
    };
  }

  const typed = candidate as Partial<AppData>;
  if (!wrapperMeta.version && typed.meta?.datosVersion) {
    wrapperMeta.version = typed.meta.datosVersion;
  }
  if (!wrapperMeta.exportedAt && typed.meta?.ultimaActualizacion) {
    wrapperMeta.exportedAt = typed.meta.ultimaActualizacion;
  }
  if (!wrapperMeta.source && typed.meta?.fuenteOficial) {
    wrapperMeta.source = typed.meta.fuenteOficial;
  }

  return { ok: true, data: typed, wrapperMeta, structure };
}

function getMaxFecha(data: Partial<AppData>): string {
  let max = '';
  for (const v of data.ventas || []) {
    if (v?.fecha && v.fecha > max) max = v.fecha;
  }
  for (const p of data.produccion || []) {
    if (p?.fecha && p.fecha > max) max = p.fecha;
  }
  for (const g of data.gastos || []) {
    if (g?.fecha && g.fecha > max) max = g.fecha;
  }
  return max;
}

/**
 * Computes detailed comparison between current system records and incoming backup:
 * Identifies added, modified, unchanged, and omitted/deleted records for each collection.
 */
export function computeDetailedImportDiff(
  currentData: AppData,
  incomingData: AppData
): {
  collections: CollectionRecordDiff[];
  totals: {
    totalAgregados: number;
    totalModificados: number;
    totalSinCambios: number;
    totalOmitidos: number;
    totalActual: number;
    totalEntrante: number;
  };
} {
  const collectionSpecs: Array<{
    key: keyof AppData;
    label: string;
    describe: (item: any) => string;
  }> = [
    {
      key: 'ventas',
      label: 'Ventas (Vales)',
      describe: (v) => `Vale #${v.vale || 'S/N'} (${v.fecha || 'Sin fecha'}) - $${v.importeTotal ?? 0} [${v.cliente || 'Cliente'}]`,
    },
    {
      key: 'produccion',
      label: 'Producción (Lotes)',
      describe: (p) => `${p.producto || 'Lote'} (${p.fecha || 'Sin fecha'}) - ${p.cantidad ?? 0} uds`,
    },
    {
      key: 'gastos',
      label: 'Gastos y Salarios',
      describe: (g) => `${g.concepto || 'Gasto'} (${g.fecha || 'Sin fecha'}) - $${g.importe ?? 0} [${g.categoria || 'Gasto'}]`,
    },
    {
      key: 'almacen',
      label: 'Almacén (Inventario)',
      describe: (a) => `${a.producto || 'Material'} (${a.codigo || 'S/C'}) - Stock: ${a.existencia ?? 0} ${a.unidad || ''}`,
    },
    {
      key: 'repartos',
      label: 'Repartos Semanales',
      describe: (r) => `Semana ${r.desde || ''} al ${r.hasta || ''} (${r.estado || 'Pendiente'}) - Utilidad: $${r.utilidadNeta ?? 0}`,
    },
    {
      key: 'clientes',
      label: 'Clientes',
      describe: (c) => `${c.nombre || 'Cliente'} (${c.telefono || 'Sin tel.'})`,
    },
    {
      key: 'facturas',
      label: 'Facturas',
      describe: (f) => `Factura ${f.numero || 'S/N'} (${f.cliente || ''}) - $${f.importeTotal ?? 0}`,
    },
    {
      key: 'recetas',
      label: 'Recetas',
      describe: (r) => `Receta ${r.nombre || 'S/N'} (Costo: $${r.costoTotal ?? 0})`,
    },
    {
      key: 'productos',
      label: 'Productos y Precios',
      describe: (p) => `${p.nombre || 'Producto'} (Precio: $${p.precio ?? 0})`,
    },
    {
      key: 'justificaciones',
      label: 'Justificaciones',
      describe: (j) => `${j.fecha || 'General'}: ${(j.nota || '').slice(0, 30)}...`,
    },
  ];

  let totalAgregados = 0;
  let totalModificados = 0;
  let totalSinCambios = 0;
  let totalOmitidos = 0;
  let totalActual = 0;
  let totalEntrante = 0;

  const collections: CollectionRecordDiff[] = [];

  for (const spec of collectionSpecs) {
    const curArr = (Array.isArray(currentData[spec.key]) ? currentData[spec.key] : []) as Array<Record<string, any>>;
    const incArr = (Array.isArray(incomingData[spec.key]) ? incomingData[spec.key] : []) as Array<Record<string, any>>;

    const curMap = new Map<string, Record<string, any>>();
    for (const item of curArr) {
      if (item && item.id) curMap.set(String(item.id), item);
    }

    const incMap = new Map<string, Record<string, any>>();
    for (const item of incArr) {
      if (item && item.id) incMap.set(String(item.id), item);
    }

    let agregados = 0;
    let modificados = 0;
    let sinCambios = 0;
    let omitidos = 0;

    const muestrasAgregados: string[] = [];
    const muestrasModificados: string[] = [];
    const muestrasOmitidos: string[] = [];

    // Check incoming items: added or modified or unchanged
    for (const incItem of incArr) {
      if (!incItem || !incItem.id) continue;
      const curItem = curMap.get(String(incItem.id));
      if (!curItem) {
        agregados++;
        if (muestrasAgregados.length < 5) {
          muestrasAgregados.push(spec.describe(incItem));
        }
      } else {
        const isDiff = JSON.stringify(curItem) !== JSON.stringify(incItem);
        if (isDiff) {
          modificados++;
          if (muestrasModificados.length < 5) {
            muestrasModificados.push(spec.describe(incItem));
          }
        } else {
          sinCambios++;
        }
      }
    }

    // Check current items missing in incoming: omitted / lost
    for (const curItem of curArr) {
      if (!curItem || !curItem.id) continue;
      if (!incMap.has(String(curItem.id))) {
        omitidos++;
        if (muestrasOmitidos.length < 5) {
          muestrasOmitidos.push(spec.describe(curItem));
        }
      }
    }

    totalAgregados += agregados;
    totalModificados += modificados;
    totalSinCambios += sinCambios;
    totalOmitidos += omitidos;
    totalActual += curArr.length;
    totalEntrante += incArr.length;

    collections.push({
      collection: String(spec.key),
      label: spec.label,
      agregados,
      modificados,
      sinCambios,
      omitidosOEliminados: omitidos,
      totalActual: curArr.length,
      totalEntrante: incArr.length,
      muestrasAgregados,
      muestrasModificados,
      muestrasOmitidos,
    });
  }

  return {
    collections,
    totals: {
      totalAgregados,
      totalModificados,
      totalSinCambios,
      totalOmitidos,
      totalActual,
      totalEntrante,
    },
  };
}

/**
 * Validates an incoming backup/JSON dataset before import:
 * - Performs strict structure validation
 * - Identifies versions and dates
 * - Computes detailed substitution diffs (agregados, modificados, omitidos)
 * - Detects duplicate IDs & broken loteId references
 * - Detects production batches without corresponding salary expenses
 */
export function analyzeImportDataset(
  rawText: string,
  currentData: AppData,
  fileName?: string
): ImportAnalysisResult {
  const emptyCounts = {
    ventas: currentData.ventas.length,
    produccion: currentData.produccion.length,
    gastos: currentData.gastos.length,
    almacen: currentData.almacen.length,
    recetas: (currentData.recetas || []).length,
    repartos: currentData.repartos.length,
  };

  const currentMaxFecha = getMaxFecha(currentData);
  const activaHash = computeDatasetFingerprint(currentData);
  const activaVersion = currentData.meta?.datosVersion || 'v1.0-oficial';

  const extracted = extractBackupPayload(rawText);
  if (!extracted.ok) {
    const fallbackStructure: StructureValidationResult = extracted.structure || {
      valid: false,
      errors: [extracted.error],
      warnings: [],
      collectionsFound: [],
      missingRequired: ['meta', 'caja', 'ventas', 'produccion', 'gastos'],
    };

    return {
      ok: false,
      fileName,
      fatalErrors: [extracted.error],
      warnings: [],
      requiresExplicitConfirmation: false,
      metadata: {
        version: 'Desconocida',
        exportedAt: null,
        source: fileName || 'Archivo externo',
        hashDatos: '',
        checksumMatch: null,
      },
      structureValidation: fallbackStructure,
      versionComparison: {
        archivoVersion: 'Desconocida',
        activaVersion,
        archivoExportadoEn: null,
        activaActualizadaEn: currentData.meta?.ultimaActualizacion || null,
        archivoHash: '',
        activaHash,
        esVersionAnterior: false,
        esMismaVersion: false,
      },
      detailedDiff: [],
      summaryDiff: {
        totalAgregados: 0,
        totalModificados: 0,
        totalSinCambios: 0,
        totalOmitidos: 0,
        totalActual: emptyCounts.ventas + emptyCounts.produccion + emptyCounts.gastos,
        totalEntrante: 0,
      },
      integrityBeforeRepair: null,
      unlinkedProduccionCount: 0,
      unlinkedProduccionSamples: [],
      missingFromIncoming: [],
      dateComparison: {
        currentMaxFecha,
        incomingMaxFecha: '',
        incomingIsOlder: false,
      },
      counts: {
        current: emptyCounts,
        incoming: { ventas: 0, produccion: 0, gastos: 0, almacen: 0, recetas: 0, repartos: 0 },
      },
      parsedData: null,
    };
  }

  const incoming = extracted.data;
  const incomingAsApp = {
    ...currentData,
    ...incoming,
    repartos: Array.isArray(incoming.repartos) ? incoming.repartos : [],
    clientes: Array.isArray(incoming.clientes) ? incoming.clientes : [],
    productos: Array.isArray(incoming.productos) ? incoming.productos : [],
    produccion: Array.isArray(incoming.produccion) ? incoming.produccion : [],
    ventas: Array.isArray(incoming.ventas) ? incoming.ventas : [],
    gastos: Array.isArray(incoming.gastos) ? incoming.gastos : [],
    almacen: Array.isArray(incoming.almacen) ? incoming.almacen : [],
    facturas: Array.isArray(incoming.facturas) ? incoming.facturas : [],
    justificaciones: Array.isArray(incoming.justificaciones) ? incoming.justificaciones : [],
    recetas: Array.isArray(incoming.recetas) ? incoming.recetas : [],
    usuariosAutorizados: Array.isArray(incoming.usuariosAutorizados) ? incoming.usuariosAutorizados : [],
  } as AppData;

  const integrityBeforeRepair = verifyDatasetIntegrity(incomingAsApp);
  const computedHash = computeDatasetFingerprint(incomingAsApp);
  const checksumMatch = extracted.wrapperMeta.hashDatos
    ? extracted.wrapperMeta.hashDatos === computedHash
    : null;

  // Detect production lotes without a linked salary gasto (critical silent-loss detector!)
  const linkedLoteIds = new Set<string>();
  for (const g of incomingAsApp.gastos) {
    if (isProductionSalaryGasto(g) && g.loteId) {
      linkedLoteIds.add(g.loteId);
    }
  }
  const unlinkedLotes = incomingAsApp.produccion.filter((p) => !linkedLoteIds.has(p.id));

  // Compute detailed diff of records
  const diffResult = computeDetailedImportDiff(currentData, incomingAsApp);

  // Missing collections detector
  const missingFromIncoming: MissingCollectionDiff[] = diffResult.collections
    .filter((d) => d.omitidosOEliminados > 0)
    .map((d) => ({
      collection: d.collection,
      label: d.label,
      currentCount: d.totalActual,
      incomingCount: d.totalEntrante,
      missingCount: d.omitidosOEliminados,
      newCount: d.agregados,
      sampleMissing: d.muestrasOmitidos,
    }));

  const incomingMaxFecha = getMaxFecha(incomingAsApp);
  const incomingIsOlder = Boolean(currentMaxFecha && incomingMaxFecha && incomingMaxFecha < currentMaxFecha);

  const archivoVersion = extracted.wrapperMeta.version || incomingAsApp.meta?.datosVersion || incomingMaxFecha || 'Sin versión';
  const archivoExportadoEn = extracted.wrapperMeta.exportedAt || incomingAsApp.meta?.ultimaActualizacion || null;
  const activaActualizadaEn = currentData.meta?.ultimaActualizacion || null;
  const esMismaVersion = archivoVersion === activaVersion && computedHash === activaHash;

  const versionComparison: VersionComparisonResult = {
    archivoVersion,
    activaVersion,
    archivoExportadoEn,
    activaActualizadaEn,
    archivoHash: computedHash,
    activaHash,
    esVersionAnterior: incomingIsOlder,
    esMismaVersion,
  };

  const warnings: string[] = [];
  if (!extracted.structure.valid) {
    warnings.push(...extracted.structure.errors);
  }
  if (extracted.structure.warnings.length > 0) {
    warnings.push(...extracted.structure.warnings);
  }
  if (!integrityBeforeRepair.valid) {
    warnings.push(
      `Integridad previa: ${integrityBeforeRepair.errors.length} anomalía(s) detectada(s) (${integrityBeforeRepair.errors[0]}).`
    );
  }
  if (unlinkedLotes.length > 0) {
    warnings.push(
      `Gastos salariales faltantes: ${unlinkedLotes.length} lote(s) en el respaldo no tienen gasto salarial vinculado.`
    );
  }
  if (diffResult.totals.totalOmitidos > 0) {
    const omittedCollections = diffResult.collections
      .filter((d) => d.omitidosOEliminados > 0)
      .map((d) => `${d.label} (${d.omitidosOEliminados})`)
      .join(', ');
    warnings.push(
      `¡Atención! Se omitirán/sustituirán ${diffResult.totals.totalOmitidos} registros existentes en la base actual: ${omittedCollections}.`
    );
  }
  if (incomingIsOlder) {
    warnings.push(
      `El respaldo tiene fecha máxima (${incomingMaxFecha}) anterior a la base actual (${currentMaxFecha}).`
    );
  }
  if (checksumMatch === false) {
    warnings.push('La huella digital (checksum) del respaldo no coincide con su contenido declarado.');
  }

  const requiresExplicitConfirmation =
    diffResult.totals.totalOmitidos > 0 ||
    !integrityBeforeRepair.valid ||
    unlinkedLotes.length > 0 ||
    missingFromIncoming.length > 0 ||
    incomingIsOlder ||
    checksumMatch === false;

  return {
    ok: true,
    fileName,
    fatalErrors: [],
    warnings,
    requiresExplicitConfirmation,
    metadata: {
      version: archivoVersion,
      exportedAt: archivoExportadoEn,
      source: extracted.wrapperMeta.source || fileName || 'Respaldo JSON',
      hashDatos: computedHash,
      checksumMatch,
    },
    structureValidation: extracted.structure,
    versionComparison,
    detailedDiff: diffResult.collections,
    summaryDiff: diffResult.totals,
    integrityBeforeRepair,
    unlinkedProduccionCount: unlinkedLotes.length,
    unlinkedProduccionSamples: unlinkedLotes.slice(0, 5).map((l) => ({
      id: l.id,
      fecha: l.fecha,
      producto: l.producto,
    })),
    missingFromIncoming,
    dateComparison: {
      currentMaxFecha,
      incomingMaxFecha,
      incomingIsOlder,
    },
    counts: {
      current: emptyCounts,
      incoming: {
        ventas: incomingAsApp.ventas.length,
        produccion: incomingAsApp.produccion.length,
        gastos: incomingAsApp.gastos.length,
        almacen: incomingAsApp.almacen.length,
        recetas: (incomingAsApp.recetas || []).length,
        repartos: incomingAsApp.repartos.length,
      },
    },
    parsedData: incoming,
  };
}

export function buildOfficialExportEnvelope(
  data: AppData,
  storageKey = 'dulceria_tatao_data_v2',
  source = 'Firestore / Base Oficial Dulcería TATAO'
) {
  const exportedAt = new Date().toISOString();
  const hashDatos = computeDatasetFingerprint(data);
  const integrity = verifyDatasetIntegrity(data);
  const version = data.meta?.datosVersion || `${exportedAt.slice(0, 10)}`;

  return {
    [storageKey]: JSON.stringify(data),
    backupMeta: {
      version,
      exportedAt,
      source,
      hashDatos,
      integrityValid: integrity.valid,
      counts: {
        ventas: data.ventas.length,
        produccion: data.produccion.length,
        gastos: data.gastos.length,
        almacen: data.almacen.length,
        recetas: (data.recetas || []).length,
        repartos: data.repartos.length,
      },
    },
  };
}

export const AUTO_BACKUP_HISTORY_STORAGE_KEY = 'dulceria_tatao_auto_backup_history_v1';

export function createBackupSnapshot(
  data: AppData,
  motivo: string,
  storageKey = 'dulceria_tatao_data_v2',
  source = 'Respaldo Local Dulcería TATAO'
): PuntoRestauracionSnapshot {
  const nowIso = new Date().toISOString();
  const envelope = buildOfficialExportEnvelope(data, storageKey, source);
  return {
    id: generateUniqueId('bkp'),
    fecha: nowIso,
    motivo,
    version: data.meta?.datosVersion || 'Oficial',
    hashDatos: envelope.backupMeta.hashDatos,
    resumen: {
      ventas: data.ventas.length,
      produccion: data.produccion.length,
      gastos: data.gastos.length,
      almacen: data.almacen.length,
      recetas: (data.recetas || []).length,
      repartos: data.repartos.length,
    },
    snapshotJson: JSON.stringify(envelope, null, 2),
  };
}

export function loadBackupHistory(storage?: Pick<Storage, 'getItem'>): PuntoRestauracionSnapshot[] {
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!store) return [];
    const raw = store.getItem(AUTO_BACKUP_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PuntoRestauracionSnapshot =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string' && typeof item.snapshotJson === 'string')
    );
  } catch {
    return [];
  }
}

export function appendBackupHistorySnapshot(
  snapshot: PuntoRestauracionSnapshot,
  maxEntries = 5,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): PuntoRestauracionSnapshot[] {
  const current = loadBackupHistory(storage);
  if (current[0] && current[0].hashDatos === snapshot.hashDatos && current[0].motivo === snapshot.motivo) {
    return current;
  }

  const next = [snapshot, ...current].slice(0, Math.max(1, maxEntries));
  const store = storage || (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!store) return next;

  // Try saving up to maxEntries; if localStorage quota is tight, trim older entries cleanly
  for (let limit = next.length; limit >= 1; limit--) {
    const trimmed = next.slice(0, limit);
    try {
      store.setItem(AUTO_BACKUP_HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
      return trimmed;
    } catch {
      // Retry with fewer entries if storage quota exceeded
    }
  }
  return current;
}
