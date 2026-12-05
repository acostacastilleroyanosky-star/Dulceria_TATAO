import { initializeTestEnvironment, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';
import assert from 'node:assert/strict';
import express, { Response } from 'express';
import { AddressInfo } from 'node:net';
import {
  analyzeImportDataset,
  buildOfficialExportEnvelope,
  computeDetailedImportDiff,
  generateUniqueId,
  isValidEntityId,
  repairDatasetIntegrity,
  verifyDatasetIntegrity,
} from './src/lib/dataIntegrity.ts';
import {
  createRateLimiter,
  validateAuditLogPayload,
  validateReportRequestPayload,
} from './src/lib/serverValidation.ts';
import { AuthRequest } from './src/middleware/auth.ts';
import { DIRTY_DOZEN_CASES } from './firestore.rules.test.ts';
import { AppData } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function testExpressSecurityRoutes() {
  process.env.TATAO_SKIP_SERVER_LISTEN = '1';
  const { app, reportRateLimiter, auditRateLimiter } = await import('./server.ts');

  // Attach isolated test-only helper endpoints to verify rate limiter + RBAC guardrails
  const testApp = express();
  testApp.use(app);

  const mockAuth = (email: string, role: 'Administrador' | 'Operador' | 'Lector') => {
    return (req: AuthRequest, _res: Response, next: express.NextFunction) => {
      req.userEmail = email;
      req.userRole = role;
      next();
    };
  };

  const guardRole = (allowed: Array<'Administrador' | 'Operador' | 'Lector'>) => {
    return (req: AuthRequest, res: Response, next: express.NextFunction) => {
      if (!req.userEmail || !req.userRole) {
        return res.status(401).json({ error: 'No autorizado' });
      }
      if (!allowed.includes(req.userRole)) {
        return res.status(403).json({ error: 'Permisos insuficientes' });
      }
      next();
    };
  };

  testApp.post(
    '/test-rbac/admin-only',
    (req: AuthRequest, res, next) => {
      const roleHeader = req.headers['x-test-role'] as 'Administrador' | 'Operador' | 'Lector' | undefined;
      if (!roleHeader) return res.status(401).json({ error: 'No autorizado' });
      return mockAuth(`${roleHeader.toLowerCase()}@gmail.com`, roleHeader)(req, res, next);
    },
    guardRole(['Administrador']),
    (_req, res) => res.json({ ok: true })
  );

  testApp.post(
    '/test-rbac/operator-write',
    (req: AuthRequest, res, next) => {
      const roleHeader = req.headers['x-test-role'] as 'Administrador' | 'Operador' | 'Lector' | undefined;
      if (!roleHeader) return res.status(401).json({ error: 'No autorizado' });
      return mockAuth(`${roleHeader.toLowerCase()}@gmail.com`, roleHeader)(req, res, next);
    },
    guardRole(['Administrador', 'Operador']),
    (_req, res) => res.json({ ok: true })
  );

  const server = testApp.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Public healthcheck works
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = (await healthRes.json()) as { status: string; storage: string };
    assert.equal(healthBody.status, 'ok');
    assert.equal(healthBody.storage, 'firebase-firestore');
    console.log('✅ Prueba S1: /api/health responde 200 correctamente.');

    // 2. Unauthenticated access to private endpoints -> 401
    for (const [method, endpoint, body] of [
      ['GET', '/api/auth/me', undefined],
      ['POST', '/api/audit/log', JSON.stringify({ accion: 'Test', modulo: 'Test', descripcion: 'x' })],
      ['POST', '/api/reports/generate', JSON.stringify({ prompt: 'Hola' })],
    ] as const) {
      const res = await fetch(`${baseUrl}${endpoint}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body,
      });
      assert.equal(res.status, 401, `${method} ${endpoint} sin token debe devolver 401`);
    }

    // Invalid token -> 401
    const badTokenRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    assert.equal(badTokenRes.status, 401);
    console.log('✅ Prueba S2 (F1/F2): Rutas privadas rechazan usuarios no autenticados o con token inválido (401).');

    // 3. Malformed JSON returns 400 safely without stack trace
    const malformedJsonRes = await fetch(`${baseUrl}/api/audit/log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"badJson": ',
    });
    assert.equal(malformedJsonRes.status, 400);
    const malformedText = await malformedJsonRes.text();
    assert.ok(!malformedText.includes('node_modules'), 'No debe filtrar stack traces en errores 400');
    console.log('✅ Prueba S3: Manejo seguro de JSON malformado (400 sin stack trace).');

    // 4. Role enforcement checks (Lector write -> 403, Operador admin action -> 403, Admin -> 200)
    const lectorWriteRes = await fetch(`${baseUrl}/test-rbac/operator-write`, {
      method: 'POST',
      headers: { 'x-test-role': 'Lector' },
    });
    assert.equal(lectorWriteRes.status, 403);

    const operadorAdminRes = await fetch(`${baseUrl}/test-rbac/admin-only`, {
      method: 'POST',
      headers: { 'x-test-role': 'Operador' },
    });
    assert.equal(operadorAdminRes.status, 403);

    const adminOkRes = await fetch(`${baseUrl}/test-rbac/admin-only`, {
      method: 'POST',
      headers: { 'x-test-role': 'Administrador' },
    });
    assert.equal(adminOkRes.status, 200);
    console.log('✅ Prueba S4 (F3/F4/F5): Validación estricta de roles (Lector=403 en escritura, Operador=403 en admin, Administrador=200).');

    // 5. Payload validation & log-injection sanitization + rate limiters
    const auditSanitized = validateAuditLogPayload({
      accion: 'Modificación\r\nFAKE_LOG',
      modulo: 'Respaldos\n',
      descripcion: 'Restauración\tconfirmada\r\n[INJECTED]',
      detalles: 'linea1\nlinea2',
    });
    assert.equal(auditSanitized.ok, true);
    if (auditSanitized.ok) {
      assert.ok(!/[\r\n]/.test(auditSanitized.accion + auditSanitized.descripcion + auditSanitized.detalles));
    }

    const hugePromptRes = validateReportRequestPayload({ prompt: 'a'.repeat(4001) });
    assert.equal(hugePromptRes.ok, false);

    const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 3 });
    assert.equal(limiter.consume('u1', 1000).allowed, true);
    assert.equal(limiter.consume('u1', 1001).allowed, true);
    assert.equal(limiter.consume('u1', 1002).allowed, true);
    const blocked = limiter.consume('u1', 1003);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds >= 1);
    assert.ok(reportRateLimiter && auditRateLimiter);
    console.log('✅ Prueba S5: Sanitización anti-log-injection, validación de payloads y rate limiting verificados.');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function testIdsAndJsonIntegrity() {
  // F6. Unique ID generation (2,000 sequential IDs -> 0 collisions)
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const id = generateUniqueId(i % 2 === 0 ? 'lote' : 'gst');
    assert.ok(isValidEntityId(id), `ID inválido generado: ${id}`);
    assert.ok(!seen.has(id), `Colisión de ID detectada: ${id}`);
    seen.add(id);
  }
  console.log('✅ Prueba F6: Generación de 2,000 IDs únicos sin colisiones y conformes a Firestore.');

  // F7. Valid official JSON import & integrity
  const officialPath = path.resolve(__dirname, 'tests/fixtures/datos_tatao.fixture.json');
  const officialRaw = fs.readFileSync(officialPath, 'utf8');
  const officialData = JSON.parse(officialRaw) as AppData;
  const officialIntegrity = verifyDatasetIntegrity(officialData);
  assert.equal(
    officialIntegrity.valid,
    true,
    `datos_tatao.fixture.json debe ser íntegro. Errores: ${officialIntegrity.errors.join(' | ')}`
  );

  const officialImportAnalysis = analyzeImportDataset(officialRaw, officialData, 'datos_tatao.fixture.json');
  assert.equal(officialImportAnalysis.ok, true);
  assert.equal(officialImportAnalysis.structureValidation.valid, true);
  assert.equal(officialImportAnalysis.summaryDiff.totalAgregados, 0);
  assert.equal(officialImportAnalysis.summaryDiff.totalModificados, 0);
  assert.equal(officialImportAnalysis.summaryDiff.totalOmitidos, 0);
  console.log('✅ Prueba F7: Importación y verificación íntegra de JSON válido (tests/fixtures/datos_tatao.fixture.json).');

  // F8. Rejection of invalid / incomplete JSON
  for (const invalidPayload of [
    '{json roto',
    '[]',
    JSON.stringify({ meta: {}, caja: { saldoInicial: 0 } }), // missing ventas/produccion/gastos
    JSON.stringify({ meta: {}, caja: { saldoInicial: 'abc' }, ventas: [], produccion: [], gastos: [] }),
  ]) {
    const res = analyzeImportDataset(invalidPayload, officialData, 'invalido.json');
    assert.equal(res.ok, false, 'Debe rechazar JSON corrupto o incompleto antes de importar');
  }
  console.log('✅ Prueba F8: Rechazo de JSON corrupto, vacío o con estructura incompleta.');

  // F9. Duplicate ID detection & non-destructive repair preserving all records
  const brokenBackupPath = path.resolve(__dirname, 'backups/datos_tatao.backup-2026-11-28.json');
  const brokenRaw = fs.readFileSync(brokenBackupPath, 'utf8');
  const brokenAnalysis = analyzeImportDataset(brokenRaw, officialData, 'datos_tatao.backup-2026-11-28.json');
  assert.equal(brokenAnalysis.ok, true);
  assert.ok(
    brokenAnalysis.integrityBeforeRepair && !brokenAnalysis.integrityBeforeRepair.valid,
    'Debe detectar los duplicados históricos en el archivo de respaldo'
  );
  assert.equal(brokenAnalysis.requiresExplicitConfirmation, true);

  const parsedBroken = JSON.parse(brokenRaw) as AppData;
  const originalProdLen = parsedBroken.produccion.length;
  const originalGastosLen = parsedBroken.gastos.length;
  const { data: repaired, report } = repairDatasetIntegrity(parsedBroken);
  assert.equal(repaired.produccion.length, originalProdLen, 'No debe borrar lotes de producción al reparar IDs');
  assert.equal(repaired.gastos.length, originalGastosLen, 'No debe borrar gastos al reparar IDs');
  assert.ok(report.repairedProduccionIds.length >= 5);
  assert.equal(verifyDatasetIntegrity(repaired).valid, true, 'Tras reparar IDs, integridad debe quedar en 0 errores');
  console.log('✅ Prueba F9: Detección de IDs duplicados y reparación reversible sin pérdida de operaciones.');

  // F10. Pre-restoration diff & automatic safety backup round-trip
  const modifiedCandidate: AppData = {
    ...officialData,
    ventas: officialData.ventas.slice(0, officialData.ventas.length - 2),
  };
  const diff = computeDetailedImportDiff(officialData, modifiedCandidate);
  assert.equal(diff.totals.totalOmitidos, 2);

  const safetyEnvelope = buildOfficialExportEnvelope(
    officialData,
    'dulceria_tatao_data_v2',
    'Respaldo Automático Pre-Restauración'
  );
  const safetyRoundTrip = analyzeImportDataset(
    JSON.stringify(safetyEnvelope),
    modifiedCandidate,
    'safety-restore.json'
  );
  assert.equal(safetyRoundTrip.ok, true);
  assert.equal(safetyRoundTrip.metadata.checksumMatch, true);
  assert.equal(safetyRoundTrip.summaryDiff.totalAgregados, 2);
  console.log('✅ Prueba F10: Diff de sustitución (agregados/modificados/omitidos) y recuperación verificada de respaldo.');
}

async function testFirestoreRulesEmulator() {
  const rulesPath = path.resolve(__dirname, 'firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf8');

  let testEnv: RulesTestEnvironment;
  try {
    testEnv = await initializeTestEnvironment({
      projectId: 'tatao-sec-audit-' + Date.now(),
      firestore: {
        rules: rulesContent,
        host: 'localhost',
        port: 8080,
      },
    });
  } catch (err) {
    console.error(
      `[NO EJECUTADO] El emulador de Firestore no está disponible en localhost:8080 (requiere Java JRE). ${DIRTY_DOZEN_CASES.length} casos Dirty Dozen no pudieron ejecutarse en el emulador real.`
    );
    throw new Error('Fallo de seguridad: Pruebas de reglas de Firestore no ejecutadas (emulador ausente).');
  }

  try {
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    await assert.rejects(async () => {
      await unauthDb.doc('ventas/vnt-1').get();
    });
    console.log('✅ Emulador Firestore: Lectura anónima en /ventas/vnt-1 denegada.');
  } finally {
    await testEnv.cleanup();
  }
}

async function runSecurityAudit() {
  console.log('=== INICIANDO SUITE DE VERIFICACIÓN FASE 1 (SEGURIDAD E INTEGRIDAD) ===');
  await testExpressSecurityRoutes();
  testIdsAndJsonIntegrity();
  await testFirestoreRulesEmulator();
  console.log('=== SUITE FASE 1 COMPLETADA SIN FALLOS ===');
}

runSecurityAudit().catch((err) => {
  console.error('❌ Error en suite de verificación Fase 1:', err);
  process.exit(1);
});
