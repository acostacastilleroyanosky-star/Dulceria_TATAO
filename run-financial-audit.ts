import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  calculateDailyCashHistory,
  calculateDailyOperations,
  calculateProductSummary,
  calculateReparto,
  getGananciaUnidad,
  getPagoPorDulce,
  getPrecioVigente,
} from './src/lib/calculations';
import {
  computeFinancialStudy,
  convertPortionCost,
  evaluateRecipeCost,
} from './src/lib/financialAnalysis';
import type { AppData } from './src/types';

function makeBaseData(): AppData {
  return {
    meta: {
      siguienteVale: 1,
      periodo: { desde: '2026-11-01', hasta: '2026-11-30' },
      pagoPorDulceTrabajador: {
        Pasteles: 10,
        Conos: 15,
        Masas: 150,
        Señoritas: 15,
      },
      gananciaPorUnidad: [
        { producto: 'Pasteles', desde: '2026-09-21', valor: 41 },
        { producto: 'Conos', desde: '2026-09-21', valor: 53 },
        { producto: 'Señoritas', desde: '2026-09-21', valor: 67 },
        { producto: 'Masas', desde: '2026-09-21', valor: 0 },
      ],
      reparto: {
        fondoPct: 0.3,
        administradorPct: 0.2,
        duenos: ['Tatao', 'Carlos'],
      },
    },
    repartos: [],
    clientes: [{ id: 'cli-1', nombre: 'Café Central', telefono: '555' }],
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
      {
        id: 'prod-3',
        nombre: 'Señoritas',
        costoUnitario: null,
        precioVigente: 250,
        historicoPrecios: [{ precio: 250, desde: '2026-09-21', hasta: null }],
        activo: true,
      },
      {
        id: 'prod-4',
        nombre: 'Masas',
        costoUnitario: null,
        precioVigente: 0,
        historicoPrecios: [{ precio: 0, desde: '2026-09-21', hasta: null }],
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
        existencia: 50,
        precio: 1000, // 100 por kg = 0.1 por g
        fechaConteo: '2026-11-01',
        movimientos: [],
      },
      {
        id: 'alm-azucar',
        codigo: 'MP-0002',
        producto: 'Azúcar',
        unidad: 'lb',
        contenidoTotal: 10,
        existencia: 20,
        precio: 460, // 46 por lb (460 g) = 0.1 por g
        fechaConteo: '2026-11-01',
        movimientos: [],
      },
      {
        id: 'alm-manteca-cero',
        codigo: 'MP-0003',
        producto: 'Manteca',
        unidad: 'kg',
        contenidoTotal: 1,
        existencia: 0, // agotada
        precio: 500,
        fechaConteo: '2026-11-01',
        movimientos: [],
      },
    ],
    recetas: [
      {
        id: 'rec-pasteles',
        nombre: 'Pasteles',
        unidadesRinde: 10,
        porcentajeAdicionalCostos: 10,
        porcentajeBeneficioEsperado: 30,
        costoIngredientes: 1000, // dummy stale value to ensure live calc runs
        costoTotal: 1100,
        ingredientes: [
          {
            id: 'ing-1',
            materialId: 'alm-harina',
            materialNombre: 'Harina',
            cantidad: 2000, // 2 kg => 200
            unidadMedida: 'g',
            costoPorcion: 200,
            tipo: 'material',
          },
          {
            id: 'ing-2',
            materialId: 'alm-azucar',
            materialNombre: 'Azúcar',
            cantidad: 1000, // 1000 g => 100
            unidadMedida: 'g',
            costoPorcion: 100,
            tipo: 'material',
          },
        ],
      },
      {
        id: 'rec-conos',
        nombre: 'Cono de hojaldre',
        unidadesRinde: 10,
        porcentajeAdicionalCostos: 0,
        porcentajeBeneficioEsperado: 20,
        costoTotal: 500,
        ingredientes: [
          {
            id: 'ing-3',
            materialId: 'alm-manteca-cero',
            materialNombre: 'Manteca',
            cantidad: 1, // 500 (stock 0 => Estimado)
            unidadMedida: 'kg',
            costoPorcion: 500,
            tipo: 'material',
          },
        ],
      },
    ],
    produccion: [],
    ventas: [],
    gastos: [],
    caja: {
      saldoInicial: 1000,
      fechaInicio: '2026-11-01',
    },
  };
}

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`✅ PASS: ${name}`);
}

// 1. Conversión simétrica y receta completa (Caso 4)
check('Caso 4: Receta completa con conversiones kg/g y lb/g', () => {
  const convKgG = convertPortionCost(1000, 10, 'kg', 2000, 'g');
  assert.equal(convKgG.compatible, true);
  assert.ok(Math.abs(convKgG.cost - 200) < 1e-6);

  const convLbG = convertPortionCost(460, 10, 'lb', 1000, 'g');
  assert.equal(convLbG.compatible, true);
  assert.ok(Math.abs(convLbG.cost - 100) < 1e-6);

  const d = makeBaseData();
  const evalPasteles = evaluateRecipeCost(d.recetas![0], d.almacen, d.recetas!);
  assert.equal(evalPasteles.estadoCosteo, 'Real');
  assert.ok(Math.abs(evalPasteles.costoIngredientesReal - 300) < 1e-6);
  assert.ok(Math.abs(evalPasteles.costoMaterialesUnitario - 30) < 1e-6);
  assert.ok(Math.abs(evalPasteles.costoUnitarioTotal - 33) < 1e-6); // +10% adicional
});

// 2. Receta con material agotado / incompleta (Caso 5)
check('Caso 5: Receta con material agotado se marca Estimado y receta ausente como Pendiente', () => {
  const d = makeBaseData();
  const evalConos = evaluateRecipeCost(d.recetas![1], d.almacen, d.recetas!);
  assert.equal(evalConos.estadoCosteo, 'Estimado');

  const dIncomp = makeBaseData();
  dIncomp.recetas![1].ingredientes.push({
    id: 'ing-missing',
    materialId: 'alm-inexistente',
    materialNombre: 'Insumo Borrado',
    cantidad: 1,
    unidadMedida: 'kg',
    costoPorcion: 0,
    tipo: 'material',
  });
  const evalIncomp = evaluateRecipeCost(dIncomp.recetas![1], dIncomp.almacen, dIncomp.recetas!);
  assert.equal(evalIncomp.estadoCosteo, 'Incompleto');
});

// 3. Período sin ventas (Caso 1) y Producido y no vendido (Caso 2)
check('Casos 1 y 2: Sin ventas / Producido y no vendido (sin materiales negativos)', () => {
  const d = makeBaseData();
  d.produccion = [
    {
      id: 'lote-1',
      fecha: '2026-11-10',
      producto: 'Pasteles',
      cantidad: 40,
      merma: 0,
      costo: 40 * 170,
    },
  ];
  d.gastos = [
    {
      id: 'gst-prod-lote-1',
      fecha: '2026-11-10',
      categoria: 'Salarios',
      concepto: 'Salario Pasteles',
      importe: 400,
      formaPago: 'Efectivo',
      tipoSalario: 'Trabajadores',
      loteId: 'lote-1',
      generadoPor: 'Producción',
    },
  ];

  const study = computeFinancialStudy(d, { fechaDesde: '2026-11-10', fechaHasta: '2026-11-10' });
  // Oficial sigue con la fórmula inversa negativa intacta (0 - 400 - 0 = -400)
  assert.equal(study.summary.materialesOficialInverso, -400);
  // Estudio calcula materiales producidos reales = 40 * 30 = 1200, vendidos = 0, ganancia bruta = 0
  assert.equal(study.summary.costoMaterialesProducidoEstudio, 1200);
  assert.equal(study.summary.costoMaterialesVendidoEstudio, 0);
  assert.equal(study.summary.gananciaBrutaEstudio, 0);
  assert.equal(study.productRows[0].diferenciaStockPeriodo, 40);
});

// 4. Vendido y no producido en el período (Caso 3)
check('Caso 3: Vendido sin producción en el período conserva costo de receta y labor', () => {
  const d = makeBaseData();
  d.ventas = [
    {
      id: 'vnt-1',
      vale: '1',
      fecha: '2026-11-12',
      cliente: 'Café Central',
      lineas: [{ producto: 'Pasteles', cantidad: 20, precioUnitario: 170, importe: 3400 }],
      importeTotal: 3400,
      formaPago: 'Efectivo',
    },
  ];
  const study = computeFinancialStudy(d, { fechaDesde: '2026-11-12', fechaHasta: '2026-11-12' });
  // Costo materiales vendido = 20 * 30 = 600; Salario aplicable unidades vendidas = 20 * 10 = 200
  // Ganancia bruta estudio = 3400 - 600 - 200 = 2600
  assert.equal(study.summary.costoMaterialesVendidoEstudio, 600);
  assert.equal(study.summary.gananciaBrutaEstudio, 2600);
  assert.equal(study.summary.gananciaOficialPrevista, 20 * 41); // 820 oficial intacto
});

// 5. Producción con salarios (Caso 6) y Producción con mermas (Caso 7)
check('Casos 6 y 7: Salarios vinculados (incl. Masas vs Dulces) y mermas en producción neta', () => {
  const d = makeBaseData();
  d.produccion = [
    { id: 'l1', fecha: '2026-11-14', producto: 'Pasteles', cantidad: 50, merma: 5, costo: 50 * 170 },
    { id: 'l2', fecha: '2026-11-14', producto: 'Masas', cantidad: 2, merma: 0, costo: 0 },
  ];
  d.gastos = [
    {
      id: 'g1',
      fecha: '2026-11-14',
      categoria: 'Salarios',
      concepto: 'Salario Pasteles',
      importe: 500,
      formaPago: 'Efectivo',
      tipoSalario: 'Trabajadores',
      loteId: 'l1',
      generadoPor: 'Producción',
    },
    {
      id: 'g2',
      fecha: '2026-11-14',
      categoria: 'Salarios',
      concepto: 'Salario Masas',
      importe: 300,
      formaPago: 'Efectivo',
      tipoSalario: 'Trabajadores',
      loteId: 'l2',
      generadoPor: 'Producción',
    },
  ];
  d.ventas = [
    {
      id: 'v1',
      vale: '2',
      fecha: '2026-11-14',
      cliente: 'Café Central',
      lineas: [{ producto: 'Pasteles', cantidad: 45, precioUnitario: 170, importe: 7650 }],
      importeTotal: 7650,
      formaPago: 'Efectivo',
    },
  ];

  const study = computeFinancialStudy(d, { fechaDesde: '2026-11-14', fechaHasta: '2026-11-14' });
  assert.equal(study.summary.unidadesProducidasDulces, 50);
  assert.equal(study.summary.mermaTotalDulces, 5);
  assert.equal(study.summary.unidadesNetasDulces, 45);
  assert.equal(study.summary.salariosProduccionDulces, 500);
  assert.equal(study.summary.salariosProduccionMasas, 300);
  assert.equal(study.summary.salariosProduccionOficialPanel, 500);
  assert.equal(study.summary.salariosProduccionOficialDiario, 800);
  // El stock neto producido (45) menos vendido (45) = 0
  const pastelRow = study.productRows.find((r) => r.producto === 'Pasteles')!;
  assert.equal(pastelRow.diferenciaStockPeriodo, 0);
});

// 6. Ventas con distintas formas de pago (Caso 8) y Gastos vinculados vs no vinculados (Caso 9)
check('Casos 8 y 9: Efectivo vs Transferencia en Caja y Gastos indirectos / Otros', () => {
  const d = makeBaseData();
  d.ventas = [
    {
      id: 'v-ef',
      vale: '1',
      fecha: '2026-11-02',
      cliente: 'Café Central',
      lineas: [{ producto: 'Pasteles', cantidad: 10, precioUnitario: 170, importe: 1700 }],
      importeTotal: 1700,
      formaPago: 'Efectivo',
    },
    {
      id: 'v-tr',
      vale: '2',
      fecha: '2026-11-02',
      cliente: 'Café Central',
      lineas: [{ producto: 'Pasteles', cantidad: 10, precioUnitario: 170, importe: 1700 }],
      importeTotal: 1700,
      formaPago: 'Transferencia',
    },
  ];
  d.gastos = [
    {
      id: 'g-elec',
      fecha: '2026-11-02',
      categoria: 'Electricidad',
      concepto: 'Corriente eléctrica',
      importe: 200,
      formaPago: 'Efectivo',
    },
    {
      id: 'g-otros',
      fecha: '2026-11-02',
      categoria: 'Otros',
      concepto: 'Transporte empaque',
      importe: 150,
      formaPago: 'Efectivo',
    },
    {
      id: 'g-limp-tr',
      fecha: '2026-11-02',
      categoria: 'Limpieza',
      concepto: 'Detergente',
      importe: 100,
      formaPago: 'Banco/Transferencia',
    },
  ];

  const study = computeFinancialStudy(d, {
    fechaDesde: '2026-11-02',
    fechaHasta: '2026-11-02',
    fechaCorteCaja: '2026-11-02',
  });

  // Caja oficial: 1000 inicial + 3400 (todas ventas) - 200 (omite 'Otros') = 4200
  assert.equal(study.cashComparison.saldoFinalOficial, 4200);
  // Caja estudio: 1000 inicial + 1700 (solo Efectivo) - 350 (Elec 200 + Otros 150) = 2350
  assert.equal(study.cashComparison.saldoFinalEstudio, 2350);
  assert.equal(study.cashComparison.ventasTransferenciaFueraCaja, 1700);
  assert.equal(study.cashComparison.gastosOtrosEfectivoOmitidos, 150);
  assert.equal(study.cashComparison.gastosTransferenciaFueraCaja, 100);

  // Resultados operativos estudio:
  // Ingresos = 3400; Mat vendidos = 20 * 30 = 600; Labor = 20 * 10 = 200 => Bruta = 2600
  // Indirectos = 200 + 150 + 100 = 450 => Neta Operativa = 2150
  assert.equal(study.summary.gananciaBrutaEstudio, 2600);
  assert.equal(study.summary.costosIndirectosTotales, 450);
  assert.equal(study.summary.gananciaNetaOperativaEstudio, 2150);
});

// 7. No regresión de fórmulas oficiales + ejecución sobre fixture anonimizado
check('No regresión de cálculos oficiales y ejecución limpia sobre fixture anonimizado', () => {
  const realData = JSON.parse(fs.readFileSync('tests/fixtures/datos_tatao.fixture.json', 'utf8')) as AppData;
  const { desde, hasta } = realData.meta.periodo;

  // Verificar que los cálculos oficiales producen exactamente lo esperado
  const ventasSinMasas = realData.ventas.filter((v) => v.fecha >= desde && v.fecha <= hasta);
  const prodSinMasas = realData.produccion.filter(
    (p) => p.fecha >= desde && p.fecha <= hasta && p.producto !== 'Masas'
  );
  const offSum = calculateProductSummary(
    ventasSinMasas,
    prodSinMasas,
    realData.meta,
    realData.productos.filter((p) => p.nombre !== 'Masas')
  );
  const offDaily = calculateDailyOperations(
    ventasSinMasas,
    realData.produccion.filter((p) => p.fecha >= desde && p.fecha <= hasta),
    realData.meta
  );
  const offCash = calculateDailyCashHistory(realData.caja, realData.ventas, realData.gastos, hasta);
  const offRep = calculateReparto(offSum.total.ganancia, 0.3, 0.2, 2);

  const study = computeFinancialStudy(realData, {
    fechaDesde: desde,
    fechaHasta: hasta,
    fechaCorteCaja: hasta,
  });

  assert.equal(study.summary.ingresosTotales, offSum.total.ingresos);
  assert.equal(study.summary.salariosProduccionOficialPanel, offSum.total.salarios);
  assert.equal(study.summary.gananciaOficialPrevista, offSum.total.ganancia);
  assert.equal(
    study.summary.salariosProduccionOficialDiario,
    offDaily.reduce((s, d) => s + d.salarios, 0)
  );
  assert.equal(
    study.cashComparison.saldoFinalOficial,
    offCash.rows[offCash.rows.length - 1].saldoFinal
  );
  assert.ok(Math.abs(offRep.fondo - offSum.total.ganancia * 0.3) < 1e-6);

  // Verificar utilidades base
  assert.equal(getPagoPorDulce('Conos', realData.meta), 15);
  assert.equal(getGananciaUnidad('Masas', '2026-11-23', realData.meta), 0);
  const conosProd = realData.productos.find((p) => p.nombre === 'Conos')!;
  assert.equal(getPrecioVigente(conosProd, '2026-11-23'), 250);
});

console.log(`\n🎉 Todas las pruebas financieras (${passed}/${passed}) pasaron correctamente.`);
