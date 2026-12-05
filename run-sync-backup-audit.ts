import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  applyPendingOpsOverlay,
  createPendingOperation,
  describeSyncConflictVersions,
  isTransientNetworkError,
  loadPendingQueue,
  PendingSyncOperation,
  savePendingQueue,
} from './src/lib/syncQueue';
import {
  analyzeImportDataset,
  appendBackupHistorySnapshot,
  buildOfficialExportEnvelope,
  createBackupSnapshot,
  generateUniqueId,
  loadBackupHistory,
  repairDatasetIntegrity,
  verifyDatasetIntegrity,
} from './src/lib/dataIntegrity';
import type { AppData, GastoItem, ProduccionLote } from './src/types';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

function loadOfficialDataset(): AppData {
  const raw = fs.readFileSync(path.resolve('tests/fixtures/datos_tatao.fixture.json'), 'utf8');
  return JSON.parse(raw) as AppData;
}

function run() {
  const official = loadOfficialDataset();
  let passed = 0;

  // 1. Pérdida de conexión durante una operación y clasificación de errores transitorios
  {
    const newLote: ProduccionLote = {
      id: generateUniqueId('lote'),
      fecha: '2026-11-29',
      producto: 'Tartaletas',
      cantidad: 50,
      merma: 2,
      costo: 12500,
    };
    const newGasto: GastoItem = {
      id: `gst-prod-${newLote.id}`,
      fecha: '2026-11-29',
      categoria: 'Salarios',
      concepto: 'Salario Tartaletas',
      importe: 750,
      formaPago: 'Efectivo',
      tipoSalario: 'Trabajadores',
      loteId: newLote.id,
      generadoPor: 'Producción',
    };

    const op = createPendingOperation({
      actorEmail: 'operador@dulceriatatao.cu',
      label: 'Nuevo lote Tartaletas (2026-11-29)',
      targetPaths: [`produccion/${newLote.id}`, `gastos/${newGasto.id}`],
      serverVersions: {},
      allowedEmails: ['acostacastilleroyanosky@gmail.com'],
      payload: { kind: 'produccion_save', lote: newLote, gasto: newGasto, isUpdate: false },
    });

    assert.equal(op.status, 'pending');
    assert.equal(op.attempts, 0);
    assert.ok(op.id.startsWith('syncop-'));
    assert.equal(isTransientNetworkError({ code: 'unavailable', message: 'client is offline' }), true);
    assert.equal(isTransientNetworkError({ code: 'permission-denied', message: 'Missing permissions' }), false);

    // Simular snapshot remoto llegando antes de sincronizar la cola local: el overlay no pierde el cambio
    const overlaid = applyPendingOpsOverlay(official, [op]);
    assert.ok(overlaid.produccion.some((l) => l.id === newLote.id), 'Overlay debe conservar lote offline');
    assert.ok(overlaid.gastos.some((g) => g.id === newGasto.id), 'Overlay debe conservar salario vinculado');
    passed++;
    console.log('✓ 1. Pérdida de conexión y protección mediante cola + overlay aprobada');
  }

  // 2. Recuperación de conexión y reintento sin duplicación (idempotencia por ID único)
  {
    const lote = official.produccion[0];
    const editedLote: ProduccionLote = { ...lote, cantidad: lote.cantidad + 10 };
    const op = createPendingOperation({
      actorEmail: 'acostacastilleroyanosky@gmail.com',
      label: `Editar lote ${lote.producto}`,
      targetPaths: [`produccion/${lote.id}`],
      checkConflictPaths: [`produccion/${lote.id}`],
      serverVersions: { [`produccion/${lote.id}`]: { updatedAtMs: 1700000000000 } },
      allowedEmails: ['acostacastilleroyanosky@gmail.com'],
      payload: { kind: 'produccion_save', lote: editedLote, gasto: null, isUpdate: true },
    });

    // Reaplicar dos veces la misma operación en overlay no duplica el registro
    const once = applyPendingOpsOverlay(official, [op]);
    const twice = applyPendingOpsOverlay(once, [op]);
    assert.equal(once.produccion.filter((x) => x.id === lote.id).length, 1);
    assert.equal(twice.produccion.filter((x) => x.id === lote.id).length, 1);
    assert.equal(twice.produccion.find((x) => x.id === lote.id)?.cantidad, editedLote.cantidad);
    passed++;
    console.log('✓ 2. Recuperación e idempotencia al reintentar operación aprobada');
  }

  // 3. Reinicio del navegador durante escritura ("syncing" -> "pending")
  {
    const mem = createMemoryStorage();
    (globalThis as any).localStorage = mem;
    const interruptedOp: PendingSyncOperation = {
      ...createPendingOperation({
        actorEmail: 'acostacastilleroyanosky@gmail.com',
        label: 'Venta #999',
        targetPaths: ['ventas/vnt-999'],
        serverVersions: {},
        allowedEmails: ['acostacastilleroyanosky@gmail.com'],
        payload: {
          kind: 'entity_set',
          col: 'ventas',
          entity: { id: 'vnt-999', vale: '999', fecha: '2026-11-29', cliente: 'Carlos', lineas: [], importeTotal: 500 },
          isUpdate: false,
        },
      }),
      status: 'syncing',
      attempts: 1,
    };
    savePendingQueue([interruptedOp]);
    const reloaded = loadPendingQueue();
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].status, 'pending', 'Operación interrumpida al reiniciar debe volver a pending');
    assert.equal(reloaded[0].attempts, 1);
    delete (globalThis as any).localStorage;
    passed++;
    console.log('✓ 3. Recuperación tras reinicio del navegador aprobada');
  }

  // 4. Detección y reparación de duplicados conservando enlaces 1:1 loteId
  {
    const duplicated: AppData = {
      ...official,
      produccion: [
        { ...official.produccion[0] },
        { ...official.produccion[0], fecha: '2026-11-29', cantidad: 30 },
        ...official.produccion.slice(1),
      ],
    };
    const beforeCheck = verifyDatasetIntegrity(duplicated);
    assert.equal(beforeCheck.valid, false, 'Debe detectar IDs duplicados');

    const { data: repaired, report } = repairDatasetIntegrity(duplicated);
    assert.ok(report.repairedProduccionIds.length >= 1, 'Debe reasignar ID duplicado sin borrar el registro');
    const afterCheck = verifyDatasetIntegrity(repaired);
    assert.equal(afterCheck.valid, true, `Integridad reparada debe aprobar: ${afterCheck.errors.join(', ')}`);
    assert.equal(repaired.produccion.length, duplicated.produccion.length, 'No debe perder registros al reparar duplicados');
    passed++;
    console.log('✓ 4. Detección y reparación sin pérdida ante duplicados aprobada');
  }

  // 5. Detección y comparación clara de conflictos entre dispositivos
  {
    const baseOp = createPendingOperation({
      actorEmail: 'equipo-a@dulceriatatao.cu',
      label: 'Editar lote',
      targetPaths: ['produccion/lote-1'],
      checkConflictPaths: ['produccion/lote-1'],
      serverVersions: { 'produccion/lote-1': { updatedAtMs: 1000 } },
      allowedEmails: ['acostacastilleroyanosky@gmail.com'],
      payload: {
        kind: 'produccion_save',
        lote: { id: 'lote-1', fecha: '2026-11-29', producto: 'Eclairs', cantidad: 45, merma: 1, costo: 11250 },
        gasto: null,
        isUpdate: true,
      },
    });
    baseOp.status = 'conflict';
    baseOp.conflictInfo = {
      path: 'produccion/lote-1',
      detectedAt: new Date().toISOString(),
      remoteUpdatedAt: new Date().toISOString(),
      remoteUpdatedBy: 'equipo-b@dulceriatatao.cu',
      remoteData: { id: 'lote-1', fecha: '2026-11-29', producto: 'Eclairs', cantidad: 60, merma: 0 },
      reason: 'Modificado por otro dispositivo',
    };

    const cmp = describeSyncConflictVersions(baseOp);
    assert.ok(cmp.localSummary.includes('Cant: 45'));
    assert.ok(cmp.remoteSummary.includes('Cant: 60'));
    passed++;
    console.log('✓ 5. Comparación de conflicto local vs remoto aprobada');
  }

  // 6. Exportación, validación, historial rotativo y restauración conservando relaciones
  {
    const mem = createMemoryStorage();
    const { data: cleanOfficial } = repairDatasetIntegrity(official);
    const envelope = buildOfficialExportEnvelope(cleanOfficial);
    const rawBackup = JSON.stringify(envelope);

    const analysis = analyzeImportDataset(rawBackup, cleanOfficial, 'respaldo-test.json');
    assert.equal(analysis.ok, true);
    assert.equal(analysis.metadata.checksumMatch, true);
    assert.equal(analysis.structureValidation.valid, true);
    assert.equal(analysis.unlinkedProduccionCount, 0);

    const invalidAnalysis = analyzeImportDataset('{"invalid": true}', cleanOfficial, 'bad.json');
    assert.equal(invalidAnalysis.ok, false);

    // Historial rotativo hasta 5 elementos sin duplicar hashes consecutivos
    const s1 = createBackupSnapshot(cleanOfficial, 'Auto 1');
    appendBackupHistorySnapshot(s1, 5, mem);
    appendBackupHistorySnapshot(s1, 5, mem); // mismo hash+motivo -> no duplica
    const modified: AppData = {
      ...cleanOfficial,
      meta: { ...cleanOfficial.meta, siguienteVale: cleanOfficial.meta.siguienteVale + 1 },
    };
    const s2 = createBackupSnapshot(modified, 'Auto 2');
    appendBackupHistorySnapshot(s2, 5, mem);

    const history = loadBackupHistory(mem);
    assert.equal(history.length, 2);
    assert.equal(history[0].id, s2.id);

    const postRestoreCheck = verifyDatasetIntegrity(cleanOfficial);
    assert.equal(postRestoreCheck.valid, true);
    assert.ok(postRestoreCheck.stats.linkedSalaryGastosCount > 0, 'Debe conservar relación loteId con salarios');
    passed++;
    console.log('✓ 6. Validación, historial rotativo y restauración de respaldos aprobada');
  }

  console.log(`\n🎉 Todas las pruebas de almacenamiento, sincronización y respaldos (${passed}/6) pasaron correctamente.`);
}

run();
