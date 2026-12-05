import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  calculateDailyCashHistory,
  calculatePortionCost,
  calculateProductSummary,
} from './src/lib/calculations';
import {
  computeFinancialStudy,
  evaluateRecipeCost,
} from './src/lib/financialAnalysis';
import type { AppData } from './src/types';

function makePhase4TestData(): AppData {
  return {
    meta: {
      siguienteVale: 3,
      periodo: { desde: '2026-11-01', hasta: '2026-11-30' },
      pagoPorDulceTrabajador: { Pasteles: 10, Conos: 15, Masas: 150 },
      gananciaPorUnidad: [
        { producto: 'Pasteles', desde: '2026-09-21', valor: 41 },
        { producto: 'Conos', desde: '2026-09-21', valor: 53 },
        { producto: 'Masas', desde: '2026-09-21', valor: 0 },
      ],
      reparto: { fondoPct: 0.3, administradorPct: 0.2, duenos: ['Tatao', 'Carlos'] },
    },
    repartos: [],
    clientes: [{ id: 'cli-1', nombre: 'Café Central', telefono: '5551234' }],
    productos: [
      {
        id: 'prod-1',
        nombre: 'Pasteles',
        costoUnitario: null,
        precioVigente: 170,
        historicoPrecios: [{ precio: 170, desde: '2026-09-21', hasta: null }],
        activo: true,
      },
      {
        id: 'prod-2',
        nombre: 'Conos',
        costoUnitario: null,
        precioVigente: 250,
        historicoPrecios: [{ precio: 250, desde: '2026-09-21', hasta: null }],
        activo: true,
      },
    ],
    almacen: [
      {
        id: 'alm-harina',
        codigo: 'MP-0001',
        producto: 'Harina',
        unidad: 'kg',
        contenidoTotal: 10,
        existencia: 8,
        stockMinimo: 10,
        precio: 1000,
        fechaConteo: '2026-11-01',
        movimientos: [],
      },
      {
        id: 'alm-azucar',
        codigo: 'MP-0002',
        producto: 'Azúcar',
        unidad: 'kg',
        contenidoTotal: 10,
        existencia: 0,
        stockMinimo: 5,
        precio: 800,
        fechaConteo: '2026-11-01',
        movimientos: [],
      },
    ],
    recetas: [
      {
        id: 'rec-pasteles',
        nombre: 'Pasteles',
        unidadesRinde: 100,
        porcentajeAdicionalCostos: 20,
        porcentajeBeneficioEsperado: 30,
        costoTotal: 1200,
        costoUnitario: 12,
        precioSugeridoUnitario: 15.6,
        ingredientes: [
          {
            id: 'ing-1',
            materialId: 'alm-harina',
            materialNombre: 'Harina',
            cantidad: 5,
            unidadMedida: 'kg',
            costoPorcion: 500,
            tipo: 'material',
          },
        ],
      },
      {
        id: 'rec-conos',
        nombre: 'Conos',
        unidadesRinde: 50,
        costoTotal: 800,
        ingredientes: [
          {
            id: 'ing-2',
            materialId: 'alm-azucar',
            materialNombre: 'Azúcar',
            cantidad: 5,
            unidadMedida: 'kg',
            costoPorcion: 400,
            tipo: 'material',
          },
        ],
      },
    ],
    produccion: [
      {
        id: 'lote-1',
        fecha: '2026-11-10',
        producto: 'Pasteles',
        cantidad: 100,
        merma: 5,
        costo: 17000,
        estadoRegistro: 'Activo',
      },
    ],
    ventas: [
      {
        id: 'v-1',
        vale: '001',
        fecha: '2026-11-10',
        cliente: 'Café Central',
        lineas: [{ producto: 'Pasteles', cantidad: 20, precioUnitario: 170, importe: 3400 }],
        importeTotal: 3400,
        formaPago: 'Efectivo',
        estadoRegistro: 'Activo',
      },
      {
        id: 'v-2',
        vale: '002',
        fecha: '2026-11-11',
        cliente: 'Café Central',
        lineas: [{ producto: 'Pasteles', cantidad: 10, precioUnitario: 170, importe: 1700 }],
        importeTotal: 1700,
        formaPago: 'Transferencia',
        estadoRegistro: 'Activo',
      },
    ],
    gastos: [
      {
        id: 'g-1',
        fecha: '2026-11-10',
        categoria: 'Salarios',
        concepto: 'Salario Pasteles',
        importe: 1000,
        formaPago: 'Efectivo',
        loteId: 'lote-1',
        generadoPor: 'Producción',
        estadoRegistro: 'Activo',
      },
      {
        id: 'g-2',
        fecha: '2026-11-11',
        categoria: 'Electricidad',
        concepto: 'Corriente eléctrica',
        importe: 600,
        formaPago: 'Banco/Transferencia',
        estadoRegistro: 'Activo',
      },
      {
        id: 'g-3',
        fecha: '2026-11-11',
        categoria: 'Otros',
        concepto: 'Envases',
        importe: 200,
        formaPago: 'Efectivo',
        estadoRegistro: 'Activo',
      },
    ],
    facturas: [],
    caja: { saldoInicial: 5000, fechaInicio: '2026-11-01' },
    justificaciones: [],
  };
}

function run() {
  const data = makePhase4TestData();

  // 1. Official calculations remain completely untouched
  const officialCash = calculateDailyCashHistory(data.caja, data.ventas, data.gastos, '2026-11-30');
  // Official cash includes Transferencia sales (3400+1700=5100) and excludes 'Otros' + Banco gastos (only g-1=1000)
  assert.equal(officialCash.totales.ventas, 5100);
  assert.equal(officialCash.totales.totalGastos, 1000);
  const officialSummary = calculateProductSummary(data.ventas, data.produccion, data.meta, data.productos);
  assert.equal(officialSummary.total.ingresos, 5100);

  // 2. Two-account Cash vs Bank separation in Estudio Contable
  const study = computeFinancialStudy(data, {
    fechaDesde: '2026-11-01',
    fechaHasta: '2026-11-30',
    fechaCorteCaja: '2026-11-30',
  });

  const twoAcc = study.twoAccountReconciliation;
  // Cash: 5000 + 3400 - (1000 + 200) = 7200
  assert.equal(twoAcc.acumulado.cajaEfectivo.entradasVentas, 3400);
  assert.equal(twoAcc.acumulado.cajaEfectivo.salidasGastos, 1200);
  assert.equal(twoAcc.acumulado.cajaEfectivo.saldoFinal, 7200);
  // Bank: 0 + 1700 - 600 = 1100
  assert.equal(twoAcc.acumulado.cuentaBancaria.entradasVentas, 1700);
  assert.equal(twoAcc.acumulado.cuentaBancaria.salidasGastos, 600);
  assert.equal(twoAcc.acumulado.cuentaBancaria.saldoFinal, 1100);
  // Consolidated strictly equals sum of both
  assert.equal(twoAcc.acumulado.saldoConsolidadoTotal, 8300);
  assert.equal(
    twoAcc.acumulado.ventasTotales,
    twoAcc.acumulado.cajaEfectivo.entradasVentas + twoAcc.acumulado.cuentaBancaria.entradasVentas
  );

  // 3. Conceptual accounting double-entry balance check (Debe === Haber)
  const acc = study.conceptualAccounting;
  assert.equal(acc.soloLectura, true);
  assert.equal(acc.cuadrado, true);
  assert.ok(acc.asientosPeriodo.length >= 4);
  assert.ok(Math.abs(acc.totalDebe - acc.totalHaber) < 0.01);
  acc.asientosPeriodo.forEach((asiento) => {
    assert.ok(
      Math.abs(asiento.totalDebe - asiento.totalHaber) < 0.01,
      `Asiento ${asiento.referencia} descuadrado`
    );
  });

  // 4. Recipe live vs estimated status check
  const pastelesEval = evaluateRecipeCost(data.recetas![0], data.almacen, data.recetas!);
  const conosEval = evaluateRecipeCost(data.recetas![1], data.almacen, data.recetas!);
  assert.equal(pastelesEval.estadoCosteo, 'Real');
  assert.equal(pastelesEval.costoIngredientesReal, 500);
  assert.equal(conosEval.estadoCosteo, 'Estimado'); // Alm-azucar has existencia === 0

  // 5. Verify UI source files implement key Phase 4 safeguards
  const appCtxSrc = fs.readFileSync('src/context/AppContext.tsx', 'utf8');
  assert.match(appCtxSrc, /allowExcessAdjustment/, 'AppContext must guard negative warehouse salidas');
  assert.match(appCtxSrc, /duplicateHits/, 'AppContext must prevent duplicate invoice billing');

  const billingSrc = fs.readFileSync('src/components/BillingView.tsx', 'utf8');
  assert.match(billingSrc, /billedValeFacturaMap/, 'BillingView must mark/block already-billed vales');

  const warehouseSrc = fs.readFileSync('src/components/WarehouseView.tsx', 'utf8');
  assert.match(warehouseSrc, /stockMinimo/, 'WarehouseView must support stockMinimo alerts');

  // 6. Verify 7 canonical recipes in fixture and non-duplicating sync patch v5
  const baseline = JSON.parse(fs.readFileSync('tests/fixtures/datos_tatao.fixture.json', 'utf8')) as AppData;
  const baselineRecetas = baseline.recetas || [];
  assert.equal(baselineRecetas.length, 7, 'datos_tatao.fixture.json must define all 7 canonical recipes');
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  assert.equal(new Set(baselineRecetas.map((r) => r.id)).size, 7, 'Recipe IDs must be unique');
  assert.equal(new Set(baselineRecetas.map((r) => norm(r.nombre))).size, 7, 'Recipe names must be unique');

  const expectedSpecs: Record<string, { rinde: number; adic: number; benef: number; ingCount: number }> = {
    'masa de hojaldre con masoliver': { rinde: 1, adic: 8, benef: 0, ingCount: 3 },
    'crema pastelera': { rinde: 1, adic: 0, benef: 0, ingCount: 5 },
    'crema de guayaba': { rinde: 1, adic: 2, benef: 0, ingCount: 4 },
    'cono de hojaldre': { rinde: 44, adic: 12, benef: 32, ingCount: 3 },
    'masarreal': { rinde: 120, adic: 15, benef: 23, ingCount: 8 },
    'pasteles': { rinde: 40, adic: 12, benef: 35, ingCount: 3 },
    'senorita': { rinde: 72, adic: 11, benef: 33, ingCount: 5 },
  };
  for (const r of baselineRecetas) {
    const spec = expectedSpecs[norm(r.nombre)];
    assert.ok(spec, `Unexpected recipe in baseline: ${r.nombre}`);
    assert.equal(r.unidadesRinde, spec.rinde);
    assert.equal(r.porcentajeAdicionalCostos, spec.adic);
    assert.equal(r.porcentajeBeneficioEsperado, spec.benef);
    assert.equal(r.ingredientes.length, spec.ingCount);
  }
  assert.ok(Math.abs(calculatePortionCost(32000, 50, 'kg', 1200, 'g') - 768) < 0.001);
  assert.ok(Math.abs(calculatePortionCost(7500, 500, 'ml', 8, 'ml') - 120) < 0.001);
  assert.ok(Math.abs(calculatePortionCost(85500, 5, 'Kg', 20, 'g') - 342) < 0.001);
  assert.ok(Math.abs(calculatePortionCost(10000, 5, 'Kg', 50, 'g') - 100) < 0.001);
  assert.match(appCtxSrc, /tatao_sync_recetas_patch_v5/);
  assert.match(appCtxSrc, /!hasServerRecetas \|\| !hasServerAlmacen/);

  // 7. Verify panelEstudio (Resumen por Producto & Reparto on produced units, recipe cost, pre-indirect)
  assert.equal(study.panelEstudio.items.length, 1);
  const pePasteles = study.panelEstudio.items[0];
  assert.equal(pePasteles.producto, 'Pasteles');
  assert.equal(pePasteles.producido, 100);
  assert.equal(pePasteles.vendido, 30);
  assert.equal(pePasteles.ingresos, 5100);
  assert.equal(pePasteles.salarios, 1000);
  assert.equal(pePasteles.materiales, 500);
  assert.equal(pePasteles.ganancia, 3600);
  assert.equal(pePasteles.diferencia, 70);
  assert.equal(study.panelEstudio.total.ganancia, 3600);
  assert.equal(study.panelEstudio.reparto.ganancia, 3600);
  assert.equal(study.panelEstudio.reparto.fondo, 1080);
  assert.equal(study.panelEstudio.reparto.queda, 2520);
  assert.equal(study.panelEstudio.reparto.administrador, 504);
  assert.equal(study.panelEstudio.reparto.paraDuenos, 2016);
  assert.equal(study.panelEstudio.reparto.cadaDueno, 1008);

  console.log('ALL PHASE 4 AUDIT CHECKS PASSED');
}

run();
