import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  calculateProductSummary,
  calculateReparto,
  calculateDailyOperations,
} from './src/lib/calculations';
import type { AppData } from './src/types';

function runPanelBaselineAudit() {
  const raw = fs.readFileSync('tests/fixtures/datos_tatao.fixture.json', 'utf8');
  const data = JSON.parse(raw) as AppData;

  const desde = data.meta.periodo?.desde || '2026-09-21';
  const hasta = data.meta.periodo?.hasta || '2026-11-03';

  const ventasFiltradas = data.ventas.filter(
    (v) => v.fecha >= desde && v.fecha <= hasta && v.estadoRegistro !== 'Anulado'
  );
  const produccionFiltrada = data.produccion.filter(
    (p) => p.fecha >= desde && p.fecha <= hasta && p.estadoRegistro !== 'Anulado'
  );

  const productSummary = calculateProductSummary(ventasFiltradas, produccionFiltrada, data.meta, data.productos);
  const reparto = calculateReparto(
    productSummary.total.ganancia,
    data.meta.reparto?.fondoPct ?? 0.3,
    data.meta.reparto?.administradorPct ?? 0.2,
    (data.meta.reparto?.duenos || ['Tatao', 'Carlos']).length
  );
  const dailyOps = calculateDailyOperations(ventasFiltradas, produccionFiltrada, data.meta);

  // Client matrix
  const baseClients = Array.from(new Set(data.clientes.map((c) => c.nombre)));
  if (!baseClients.includes('Otros')) baseClients.push('Otros');
  const clientesColumns = baseClients.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));

  const dayRows = [
    { name: 'Lunes', matrix: {} as Record<string, number>, total: 0 },
    { name: 'Martes', matrix: {} as Record<string, number>, total: 0 },
    { name: 'Miércoles', matrix: {} as Record<string, number>, total: 0 },
    { name: 'Jueves', matrix: {} as Record<string, number>, total: 0 },
    { name: 'Viernes', matrix: {} as Record<string, number>, total: 0 },
    { name: 'Fin de semana (Sáb/Dom)', matrix: {} as Record<string, number>, total: 0 },
  ];
  clientesColumns.forEach((c) => {
    dayRows.forEach((r) => {
      r.matrix[c] = 0;
    });
  });

  ventasFiltradas.forEach((v) => {
    const d = new Date(v.fecha + 'T12:00:00');
    const dayOfWeek = d.getDay();
    let rowIndex = 5;
    if (dayOfWeek === 1) rowIndex = 0;
    else if (dayOfWeek === 2) rowIndex = 1;
    else if (dayOfWeek === 3) rowIndex = 2;
    else if (dayOfWeek === 4) rowIndex = 3;
    else if (dayOfWeek === 5) rowIndex = 4;

    const cli = clientesColumns.includes(v.cliente) ? v.cliente : 'Otros';
    dayRows[rowIndex].matrix[cli] = (dayRows[rowIndex].matrix[cli] || 0) + v.importeTotal;
    dayRows[rowIndex].total += v.importeTotal;
  });

  const colTotals: Record<string, number> = {};
  clientesColumns.forEach((c) => {
    colTotals[c] = dayRows.reduce((sum, r) => sum + (r.matrix[c] || 0), 0);
  });
  const grandTotal = dayRows.reduce((sum, r) => sum + r.total, 0);

  const snapshot = {
    metadata: {
      periodoAlmacenadoDatos: data.meta.periodo,
      periodoReferenciaAuditoria: { desde, hasta },
      filtrosAplicados: { cliente: 'Todos', producto: 'Todos' },
      fechaGeneracion: '2026-12-01T12:00:00.000Z',
    },
    resumenPorProducto: productSummary,
    repartoGanancia: reparto,
    ingresosPorClienteDia: {
      clientesColumns,
      dayRows,
      colTotals,
      grandTotal,
    },
    detalleDiarioOperaciones: dailyOps,
  };

  const fixtureDir = 'tests/fixtures';
  if (!fs.existsSync(fixtureDir)) {
    fs.mkdirSync(fixtureDir, { recursive: true });
  }
  const fixturePath = `${fixtureDir}/panel-baseline-reference.json`;

  if (!fs.existsSync(fixturePath)) {
    fs.writeFileSync(fixturePath, JSON.stringify(snapshot, null, 2), 'utf8');
  }

  const expected = JSON.parse(fs.readFileSync(fixturePath, 'utf8'));
  assert.equal(snapshot.resumenPorProducto.total.ingresos, expected.resumenPorProducto.total.ingresos, 'Ingresos totals match reference');
  assert.equal(snapshot.resumenPorProducto.total.ganancia, expected.resumenPorProducto.total.ganancia, 'Ganancia totals match reference');
  assert.equal(snapshot.repartoGanancia.ganancia, expected.repartoGanancia.ganancia, 'Reparto ganancia matches');
  assert.equal(snapshot.repartoGanancia.fondo, expected.repartoGanancia.fondo, 'Fondo matches');
  assert.equal(snapshot.repartoGanancia.administrador, expected.repartoGanancia.administrador, 'Administrador matches');
  assert.equal(snapshot.ingresosPorClienteDia.grandTotal, expected.ingresosPorClienteDia.grandTotal, 'Grand total cliente matrix matches');
  assert.equal(snapshot.detalleDiarioOperaciones.length, expected.detalleDiarioOperaciones.length, 'Daily operations length matches');

  console.log('ALL PANEL BASELINE REGRESSION CHECKS PASSED SUCCESSFULLY');
}

runPanelBaselineAudit();
