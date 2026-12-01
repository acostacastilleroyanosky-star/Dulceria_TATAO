import {
  AlmacenItem,
  AppData,
  GastoItem,
  MetaConfig,
  ProduccionLote,
  Producto,
  Receta,
  RepartoSemanal,
  VentaVale,
} from '../types';
import {
  calculateDailyCashHistory,
  calculateDailyOperations,
  calculateProductSummary,
  calculateReparto,
  getGananciaUnidad,
  getPagoPorDulce,
  getPrecioVigente,
  isActiveRecord,
} from './calculations';

export type CostingStatus = 'Real' | 'Estimado' | 'Incompleto' | 'Pendiente';

export interface RecipeIngredientEvaluation {
  ingredienteId: string;
  materialId: string;
  nombre: string;
  tipo: 'material' | 'receta';
  cantidad: number;
  unidadMedida: string;
  costoPorcionAlmacen: number;
  costoPorcionGuardado: number;
  disponibleEnAlmacen: boolean;
  existenciaActual: number;
  estado: CostingStatus;
  observacion?: string;
}

export interface RecipeCostEvaluation {
  recetaId: string;
  recetaNombre: string;
  unidadesRinde: number;
  porcentajeAdicional: number;
  porcentajeBeneficio: number;
  costoIngredientesReal: number;
  costoAdicional: number;
  costoTotalLote: number;
  costoMaterialesUnitario: number;
  costoUnitarioTotal: number; // incluye % adicional de receta
  precioSugeridoUnitario: number;
  estadoCosteo: CostingStatus;
  motivosEstado: string[];
  ingredientes: RecipeIngredientEvaluation[];
}

export interface ProductCostProfile {
  producto: string;
  precioVigente: number;
  pagoTrabajador: number;
  gananciaPrevistaActual: number;
  recetaVinculada: RecipeCostEvaluation | null;
  costoMaterialesUnitario: number | null;
  costoAdicionalRecetaUnitario: number | null;
  costoTotalRecetaUnitario: number | null;
  costoDirectoConSalario: number | null; // materiales unitarios + pago trabajador
  gananciaBrutaUnitariaEstudio: number | null; // precioVigente - costoMaterialesUnitario - pagoTrabajador
  margenBrutoUnitarioPct: number | null;
  estadoCosteo: CostingStatus;
  motivosEstado: string[];
}

export interface ProductComparisonRow {
  producto: string;
  estadoCosteo: CostingStatus;
  motivosEstado: string[];
  producidoBruto: number;
  merma: number;
  producidoNeto: number;
  vendido: number;
  diferenciaStockPeriodo: number; // producidoNeto - vendido
  valorProduccionVenta: number; // producidoBruto * precioVigente fecha
  ingresos: number;
  ingresosEfectivo: number;
  ingresosTransferencia: number;
  // Oficial
  salariosOficial: number;
  materialesOficialInverso: number;
  gananciaOficialPrevista: number;
  margenOficialPct: number;
  // Estudio
  costoMaterialesProducido: number | null;
  costoMaterialesVendido: number | null;
  costoDirectoProducido: number | null;
  salariosProduccionReal: number;
  salariosTeoricosTarifa: number;
  gananciaBrutaEstudio: number | null; // ingresos - costoMaterialesVendido - salariosAplicablesVendido
  margenBrutoEstudioPct: number | null;
  // Diferencia Estudio vs Oficial
  deltaMateriales: number | null;
  deltaGananciaBrutaVsPrevista: number | null;
}

export interface PeriodComparisonSummary {
  // 1. Ventas e ingresos
  ingresosTotales: number;
  ingresosEfectivo: number;
  ingresosTransferencia: number;
  // 2. Producción
  unidadesProducidasDulces: number;
  mermaTotalDulces: number;
  unidadesNetasDulces: number;
  unidadesProducidasMasas: number;
  unidadesVendidas: number;
  valorProduccionVenta: number; // campo historico lote.costo recalculado a precio vigente
  // 3. Costos de materiales
  materialesOficialInverso: number;
  costoMaterialesVendidoEstudio: number | null;
  costoMaterialesProducidoEstudio: number | null;
  comprasMaterialesGastos: number;
  productosConCostoCompleto: number;
  productosConCostoEstimado: number;
  productosConCostoPendiente: number;
  // 4. Mano de obra
  salariosProduccionOficialPanel: number; // sin Masas (calculateProductSummary)
  salariosProduccionOficialDiario: number; // con Masas (calculateDailyOperations)
  salariosProduccionRealGastos: number; // todos los GastoItem activos vinculados a lotes
  salariosProduccionDulces: number;
  salariosProduccionMasas: number;
  salariosAdministrativosYReparto: number;
  salariosManualesSinOrigen: number;
  // 5. Indirectos
  costosIndirectosElectricidad: number;
  costosIndirectosLimpieza: number;
  costosIndirectosOtros: number;
  costosIndirectosTotales: number;
  // 6. Resultados / Ganancias y Márgenes
  gananciaOficialPrevista: number;
  margenOficialPct: number;
  gananciaBrutaEstudio: number | null;
  margenBrutoEstudioPct: number | null;
  gananciaNetaOperativaEstudio: number | null; // gananciaBrutaEstudio - indirectos
  margenNetoOperativoEstudioPct: number | null;
  gananciaNetaFinalTrasAdminEstudio: number | null; // gananciaNetaOperativaEstudio - salarioAdminPagado
  // 7. Cobertura de costeo
  ingresosConCostoConocido: number;
  ingresosSinCostoReceta: number;
  coberturaCosteoPct: number;
}

export interface DailyComparisonRow {
  fecha: string;
  diaNombre: string;
  unidProducidas: number;
  merma: number;
  unidVendidas: number;
  ingresos: number;
  ingresosEfectivo: number;
  ingresosTransferencia: number;
  // Oficial (Detalle Diario actual)
  salariosOficialConMasas: number;
  materialesOficialInverso: number;
  gananciaOficialPrevista: number;
  // Estudio
  salariosDulces: number;
  salariosMasas: number;
  costoMaterialesVendidoEstudio: number | null;
  costoMaterialesProducidoEstudio: number | null;
  gastosIndirectosDia: number;
  gananciaBrutaEstudio: number | null;
  gananciaNetaEstudio: number | null;
}

export interface CashComparisonResult {
  fechaInicio: string;
  fechaCorte: string;
  saldoInicial: number;
  // Oficial
  ventasCajaOficial: number;
  gastosCajaOficial: number;
  saldoFinalOficial: number;
  // Estudio
  ventasEfectivoEstudio: number;
  ventasTransferenciaFueraCaja: number;
  gastosEfectivoConOtrosEstudio: number;
  gastosOtrosEfectivoOmitidos: number;
  gastosTransferenciaFueraCaja: number;
  saldoFinalEstudio: number;
  // Diferencia
  diferenciaSaldo: number; // saldoFinalEstudio - saldoFinalOficial
}

export interface RepartoComparisonRow {
  id: string;
  desde: string;
  hasta: string;
  estado: 'Pagado' | 'Pendiente';
  gananciaOficial: number;
  adminOficial: number;
  duenoOficial: number;
  gananciaBrutaEstudio: number | null;
  gananciaNetaEstudio: number | null;
  adminEstudioNeto: number | null;
  duenoEstudioNeto: number | null;
  deltaGanancia: number | null;
}

export interface FinancialAuditFinding {
  id: string;
  severidad: 'alta' | 'media' | 'info';
  categoria: 'Costos' | 'Mano de Obra' | 'Caja' | 'Producción' | 'Ganancias';
  titulo: string;
  detalle: string;
  impactoNumerico?: number;
}

export interface AccountFlowDetail {
  cuenta: 'Caja Física (Efectivo)' | 'Cuenta Bancaria / Transferencias';
  saldoInicial: number;
  entradasVentas: number;
  salidasGastos: number;
  flujoNeto: number;
  saldoFinal: number;
}

export interface TwoAccountReconciliation {
  acumulado: {
    fechaInicio: string;
    fechaCorte: string;
    cajaEfectivo: AccountFlowDetail;
    cuentaBancaria: AccountFlowDetail;
    saldoConsolidadoTotal: number;
    ventasTotales: number;
    gastosTotales: number;
    saldoFinalOficialCaja: number;
    diferenciaCajaVsOficial: number;
  };
  periodo: {
    fechaDesde: string;
    fechaHasta: string;
    cajaEfectivo: Omit<AccountFlowDetail, 'saldoInicial' | 'saldoFinal'>;
    cuentaBancaria: Omit<AccountFlowDetail, 'saldoInicial' | 'saldoFinal'>;
    flujoNetoConsolidado: number;
  };
}

export interface PlanCuentaItem {
  codigo: string;
  nombre: string;
  tipo: 'Activo' | 'Pasivo' | 'Patrimonio' | 'Ingreso' | 'Costo' | 'Gasto';
  naturaleza: 'Deudora' | 'Acreedora';
  fuenteEnSistema: string;
}

export interface AsientoLineaConceptual {
  codigoCuenta: string;
  nombreCuenta: string;
  debe: number;
  haber: number;
}

export interface AsientoConceptual {
  id: string;
  referencia: string;
  concepto: string;
  origen: string;
  lineas: AsientoLineaConceptual[];
  totalDebe: number;
  totalHaber: number;
}

export interface BalanceComprobacionRow {
  codigo: string;
  nombre: string;
  tipo: PlanCuentaItem['tipo'];
  debe: number;
  haber: number;
  saldo: number;
}

export interface ConceptualAccountingPreview {
  soloLectura: true;
  fechaDesde: string;
  fechaHasta: string;
  planCuentas: PlanCuentaItem[];
  matrizMapeo: {
    operacion: string;
    cuentaDebe: string;
    cuentaHaber: string;
    observacion: string;
  }[];
  asientosPeriodo: AsientoConceptual[];
  balanceComprobacion: BalanceComprobacionRow[];
  totalDebe: number;
  totalHaber: number;
  cuadrado: boolean;
  prerequisitosActivacion: string[];
}

export interface StudyPanelProductRow {
  producto: string;
  activo: boolean;
  estadoCosteo: CostingStatus;
  motivosEstado: string[];
  recetaNombre: string | null;
  costoMaterialUnitario: number | null;
  producido: number;
  merma: number;
  vendido: number;
  ingresos: number;
  salarios: number;
  materiales: number | null; // producido * costoMaterialUnitario (receta)
  ganancia: number | null; // ingresos - salarios - materiales
  margen: number | null; // ingresos > 0 ? ganancia / ingresos : 0
  diferencia: number; // producido - vendido
}

export interface StudyPanelReparto {
  ganancia: number;
  fondoPct: number;
  fondo: number;
  queda: number;
  administradorPct: number;
  administrador: number;
  paraDuenos: number;
  numDuenos: number;
  duenos: string[];
  cadaDueno: number;
  parcial: boolean;
  productosPendientes: string[];
}

export interface StudyPanelSummary {
  items: StudyPanelProductRow[];
  total: {
    producido: number;
    vendido: number;
    ingresos: number;
    salarios: number;
    materiales: number;
    ganancia: number;
    margen: number;
    diferencia: number;
    parcial: boolean;
    productosPendientes: string[];
  };
  reparto: StudyPanelReparto;
}

export interface StudyAnalysisOutput {
  profiles: ProductCostProfile[];
  productRows: ProductComparisonRow[];
  summary: PeriodComparisonSummary;
  panelEstudio: StudyPanelSummary;
  dailyRows: DailyComparisonRow[];
  cashComparison: CashComparisonResult;
  twoAccountReconciliation: TwoAccountReconciliation;
  repartoRows: RepartoComparisonRow[];
  findings: FinancialAuditFinding[];
  conceptualAccounting: ConceptualAccountingPreview;
}

const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function normalizeText(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function getWarehousePackageFactor(item: AlmacenItem): number {
  if (item.contenidoTotal && item.contenidoTotal > 0) return item.contenidoTotal;
  if (item.presentacion) {
    const matches = [...item.presentacion.trim().matchAll(/(\d+(?:[.,]\d+)?)\s*([a-zA-ZáéíóúÁÉÍÓÚñÑüÜ]+)?/g)];
    const withUnit = [...matches].reverse().find((m) => m[2] && m[2].trim().length > 0);
    if (withUnit) {
      const parsed = parseFloat(withUnit[1].replace(',', '.'));
      if (!isNaN(parsed) && parsed > 0) return parsed;
    }
  }
  return 1;
}

function normalizeUnit(unit: string): 'kg' | 'g' | 'lb' | 'l' | 'ml' | 'u' | string {
  const u = normalizeText(unit);
  if (u === 'kg' || u === 'kilogramo' || u === 'kilogramos' || u === 'kilo' || u === 'kilos') return 'kg';
  if (u === 'g' || u === 'gr' || u === 'gramo' || u === 'gramos') return 'g';
  if (u === 'lb' || u === 'lbs' || u === 'libra' || u === 'libras') return 'lb';
  if (u === 'l' || u === 'lt' || u === 'litro' || u === 'litros') return 'l';
  if (u === 'ml' || u === 'mililitro' || u === 'mililitros') return 'ml';
  if (u === 'u' || u === 'un' || u === 'ud' || u === 'uds' || u === 'unidad' || u === 'unidades') return 'u';
  return u;
}

/**
 * Symmetrical unit conversion for recipe ingredient portion cost.
 * Uses Cuban standard 1 lb = 0.46 kg = 460 g consistent with ProductsView.
 */
export function convertPortionCost(
  materialPrice: number,
  materialPackageSize: number,
  materialUnit: string,
  portionQuantity: number,
  portionUnit: string
): { cost: number; compatible: boolean } {
  if (materialPackageSize <= 0 || materialPrice <= 0 || portionQuantity <= 0) {
    return { cost: 0, compatible: materialPackageSize > 0 && materialPrice > 0 };
  }

  const mUnit = normalizeUnit(materialUnit);
  const pUnit = normalizeUnit(portionUnit);

  if (mUnit === pUnit) {
    return { cost: (portionQuantity / materialPackageSize) * materialPrice, compatible: true };
  }

  const massFactorsToGrams: Record<string, number> = { g: 1, kg: 1000, lb: 460 };
  if (massFactorsToGrams[mUnit] && massFactorsToGrams[pUnit]) {
    const portionInMatUnit =
      (portionQuantity * massFactorsToGrams[pUnit]) / massFactorsToGrams[mUnit];
    return { cost: (portionInMatUnit / materialPackageSize) * materialPrice, compatible: true };
  }

  const volumeFactorsToMl: Record<string, number> = { ml: 1, l: 1000 };
  if (volumeFactorsToMl[mUnit] && volumeFactorsToMl[pUnit]) {
    const portionInMatUnit =
      (portionQuantity * volumeFactorsToMl[pUnit]) / volumeFactorsToMl[mUnit];
    return { cost: (portionInMatUnit / materialPackageSize) * materialPrice, compatible: true };
  }

  return {
    cost: (portionQuantity / materialPackageSize) * materialPrice,
    compatible: false,
  };
}

function combineStatuses(statuses: CostingStatus[]): CostingStatus {
  if (statuses.includes('Incompleto')) return 'Incompleto';
  if (statuses.includes('Estimado')) return 'Estimado';
  if (statuses.includes('Pendiente')) return 'Pendiente';
  return 'Real';
}

/**
 * Evaluates a recipe dynamically against live Warehouse prices and stock.
 */
export function evaluateRecipeCost(
  receta: Receta,
  almacen: AlmacenItem[],
  allRecetas: Receta[] = [],
  visited: Set<string> = new Set()
): RecipeCostEvaluation {
  const motivos: string[] = [];
  const rinde = Number(receta.unidadesRinde) || 0;
  const pctAdic = Number(receta.porcentajeAdicionalCostos) || 0;
  const pctBen = Number(receta.porcentajeBeneficioEsperado) || 0;

  if (visited.has(receta.id)) {
    return {
      recetaId: receta.id,
      recetaNombre: receta.nombre,
      unidadesRinde: rinde,
      porcentajeAdicional: pctAdic,
      porcentajeBeneficio: pctBen,
      costoIngredientesReal: 0,
      costoAdicional: 0,
      costoTotalLote: 0,
      costoMaterialesUnitario: 0,
      costoUnitarioTotal: 0,
      precioSugeridoUnitario: 0,
      estadoCosteo: 'Incompleto',
      motivosEstado: ['Referencia circular detectada en sub-receta'],
      ingredientes: [],
    };
  }

  const nextVisited = new Set(visited);
  nextVisited.add(receta.id);

  if (!receta.ingredientes || receta.ingredientes.length === 0) {
    motivos.push('Receta sin ingredientes registrados');
  }
  if (rinde <= 0) {
    motivos.push('Rendimiento de receta no válido (<= 0)');
  }

  const ingEvaluations: RecipeIngredientEvaluation[] = [];
  const statuses: CostingStatus[] = [];

  (receta.ingredientes || []).forEach((ing) => {
    const savedCost = Number(ing.costoPorcion) || 0;
    if (ing.tipo === 'receta') {
      const subRec = allRecetas.find((r) => r.id === ing.materialId);
      if (!subRec) {
        statuses.push('Incompleto');
        motivos.push(`Sub-receta faltante: ${ing.materialNombre}`);
        ingEvaluations.push({
          ingredienteId: ing.id,
          materialId: ing.materialId,
          nombre: ing.materialNombre,
          tipo: 'receta',
          cantidad: ing.cantidad,
          unidadMedida: ing.unidadMedida,
          costoPorcionAlmacen: savedCost,
          costoPorcionGuardado: savedCost,
          disponibleEnAlmacen: false,
          existenciaActual: 0,
          estado: 'Incompleto',
          observacion: 'Sub-receta eliminada o no encontrada',
        });
        return;
      }

      const subEval = evaluateRecipeCost(subRec, almacen, allRecetas, nextVisited);
      const portionCost = ing.cantidad * subEval.costoUnitarioTotal;
      statuses.push(subEval.estadoCosteo);
      if (subEval.estadoCosteo !== 'Real') {
        motivos.push(`Sub-receta "${subRec.nombre}": ${subEval.motivosEstado.join('; ')}`);
      }
      ingEvaluations.push({
        ingredienteId: ing.id,
        materialId: ing.materialId,
        nombre: subRec.nombre,
        tipo: 'receta',
        cantidad: ing.cantidad,
        unidadMedida: ing.unidadMedida,
        costoPorcionAlmacen: portionCost,
        costoPorcionGuardado: savedCost,
        disponibleEnAlmacen: subEval.estadoCosteo === 'Real',
        existenciaActual: subRec.unidadesRinde || 1,
        estado: subEval.estadoCosteo,
        observacion:
          subEval.estadoCosteo === 'Real'
            ? undefined
            : `Sub-receta en estado ${subEval.estadoCosteo}`,
      });
      return;
    }

    const mat = almacen.find((m) => m.id === ing.materialId);
    if (!mat) {
      statuses.push('Incompleto');
      motivos.push(`Material no encontrado en Almacén: ${ing.materialNombre}`);
      ingEvaluations.push({
        ingredienteId: ing.id,
        materialId: ing.materialId,
        nombre: ing.materialNombre,
        tipo: 'material',
        cantidad: ing.cantidad,
        unidadMedida: ing.unidadMedida,
        costoPorcionAlmacen: savedCost,
        costoPorcionGuardado: savedCost,
        disponibleEnAlmacen: false,
        existenciaActual: 0,
        estado: 'Incompleto',
        observacion: 'No existe en Almacén',
      });
      return;
    }

    const pkgSize = getWarehousePackageFactor(mat);
    const matPrice = Number(mat.precio) || 0;
    const stock = Number(mat.existencia) || 0;
    const matLabel = mat.marca ? `${mat.producto} — ${mat.marca}` : mat.producto;

    if (matPrice <= 0) {
      statuses.push('Incompleto');
      motivos.push(`Material sin precio válido en Almacén: ${matLabel}`);
      ingEvaluations.push({
        ingredienteId: ing.id,
        materialId: ing.materialId,
        nombre: matLabel,
        tipo: 'material',
        cantidad: ing.cantidad,
        unidadMedida: ing.unidadMedida,
        costoPorcionAlmacen: savedCost,
        costoPorcionGuardado: savedCost,
        disponibleEnAlmacen: stock > 0,
        existenciaActual: stock,
        estado: 'Incompleto',
        observacion: 'Precio en Almacén igual a 0',
      });
      return;
    }

    const { cost: liveCost, compatible } = convertPortionCost(
      matPrice,
      pkgSize,
      mat.unidad,
      ing.cantidad,
      ing.unidadMedida
    );

    let ingStatus: CostingStatus = 'Real';
    let obs: string | undefined;

    if (!compatible) {
      ingStatus = 'Incompleto';
      obs = `Unidad incompatible (${ing.unidadMedida} vs ${mat.unidad})`;
      motivos.push(`${matLabel}: ${obs}`);
    } else if (stock <= 0) {
      ingStatus = 'Estimado';
      obs = 'Agotado en Almacén (usa último precio registrado)';
      motivos.push(`${matLabel}: agotado en Almacén`);
    }

    statuses.push(ingStatus);
    ingEvaluations.push({
      ingredienteId: ing.id,
      materialId: ing.materialId,
      nombre: matLabel,
      tipo: 'material',
      cantidad: ing.cantidad,
      unidadMedida: ing.unidadMedida,
      costoPorcionAlmacen: liveCost,
      costoPorcionGuardado: savedCost,
      disponibleEnAlmacen: stock > 0,
      existenciaActual: stock,
      estado: ingStatus,
      observacion: obs,
    });
  });

  const costoIngredientesReal = ingEvaluations.reduce((s, item) => s + item.costoPorcionAlmacen, 0);
  const costoAdicional = costoIngredientesReal * (pctAdic / 100);
  const costoTotalLote = costoIngredientesReal + costoAdicional;
  const costoMaterialesUnitario = rinde > 0 ? costoIngredientesReal / rinde : 0;
  const costoUnitarioTotal = rinde > 0 ? costoTotalLote / rinde : 0;
  const precioSugeridoUnitario = costoUnitarioTotal * (1 + pctBen / 100);

  let estadoCosteo: CostingStatus =
    !receta.ingredientes || receta.ingredientes.length === 0 || rinde <= 0
      ? 'Incompleto'
      : combineStatuses(statuses);

  return {
    recetaId: receta.id,
    recetaNombre: receta.nombre,
    unidadesRinde: rinde,
    porcentajeAdicional: pctAdic,
    porcentajeBeneficio: pctBen,
    costoIngredientesReal,
    costoAdicional,
    costoTotalLote,
    costoMaterialesUnitario,
    costoUnitarioTotal,
    precioSugeridoUnitario,
    estadoCosteo,
    motivosEstado: Array.from(new Set(motivos)),
    ingredientes: ingEvaluations,
  };
}

/**
 * Matches a finished product name to its recipe using clear domain conventions.
 */
export function matchRecipeForProduct(productName: string, recetas: Receta[]): Receta | null {
  const normProd = normalizeText(productName);
  if (!normProd || !recetas || recetas.length === 0) return null;

  const exact = recetas.find((r) => normalizeText(r.nombre) === normProd);
  if (exact) return exact;

  // Domain aliases observed in Dulcería TATAO
  const aliasMap: Record<string, string[]> = {
    conos: ['cono de hojaldre', 'conos de hojaldre', 'cono'],
    masas: ['masa de hojaldre con masoliver', 'masa de hojaldre'],
    pasteles: ['pasteles', 'pastel'],
    masarreal: ['masarreal', 'masa real'],
    senoritas: ['senoritas', 'senorita'],
    palmeritas: ['palmeritas', 'palmerita'],
  };

  const aliases = aliasMap[normProd] || [];
  for (const alias of aliases) {
    const found = recetas.find((r) => normalizeText(r.nombre) === alias);
    if (found) return found;
  }

  return (
    recetas.find((r) => {
      const nr = normalizeText(r.nombre);
      return nr.startsWith(normProd) || (normProd.endsWith('s') && nr.startsWith(normProd.slice(0, -1)));
    }) || null
  );
}

export function evaluateProductProfiles(
  productos: Producto[],
  recetas: Receta[],
  almacen: AlmacenItem[],
  meta: MetaConfig,
  fechaReferencia: string
): ProductCostProfile[] {
  const recipeEvalMap = new Map<string, RecipeCostEvaluation>();
  (recetas || []).forEach((r) => {
    recipeEvalMap.set(r.id, evaluateRecipeCost(r, almacen || [], recetas || []));
  });

  return (productos || []).map((prod) => {
    const matchedRecipe = matchRecipeForProduct(prod.nombre, recetas || []);
    const recipeEval = matchedRecipe ? recipeEvalMap.get(matchedRecipe.id) || null : null;
    const precioVigente = getPrecioVigente(prod, fechaReferencia);
    const pagoTrabajador = getPagoPorDulce(prod.nombre, meta);
    const gananciaPrevistaActual = getGananciaUnidad(prod.nombre, fechaReferencia, meta);

    let costoMaterialesUnitario: number | null = null;
    let costoAdicionalRecetaUnitario: number | null = null;
    let costoTotalRecetaUnitario: number | null = null;
    let estadoCosteo: CostingStatus = 'Pendiente';
    const motivosEstado: string[] = [];

    if (recipeEval && recipeEval.unidadesRinde > 0) {
      // Nota: Si la receta usa sub-recetas (ej. Cono usa Masa + Crema), costoIngredientesReal incluye
      // el costo total de la sub-receta y los ingredientes directos.
      costoMaterialesUnitario = recipeEval.costoMaterialesUnitario;
      costoAdicionalRecetaUnitario = recipeEval.costoUnitarioTotal - recipeEval.costoMaterialesUnitario;
      costoTotalRecetaUnitario = recipeEval.costoUnitarioTotal;
      estadoCosteo = recipeEval.estadoCosteo;
      motivosEstado.push(...recipeEval.motivosEstado);
    } else if (prod.costoUnitario !== null && prod.costoUnitario !== undefined && prod.costoUnitario > 0) {
      costoMaterialesUnitario = prod.costoUnitario;
      costoAdicionalRecetaUnitario = 0;
      costoTotalRecetaUnitario = prod.costoUnitario;
      estadoCosteo = 'Estimado';
      motivosEstado.push('Sin receta vinculada; usa costo unitario manual heredado');
    } else {
      motivosEstado.push('Sin receta ni costo unitario configurado');
    }

    const costoDirectoConSalario =
      costoMaterialesUnitario !== null
        ? costoMaterialesUnitario + (prod.nombre === 'Masas' ? 0 : pagoTrabajador)
        : null;

    const gananciaBrutaUnitariaEstudio =
      prod.nombre === 'Masas'
        ? 0
        : costoDirectoConSalario !== null && precioVigente > 0
        ? precioVigente - costoDirectoConSalario
        : null;

    const margenBrutoUnitarioPct =
      gananciaBrutaUnitariaEstudio !== null && precioVigente > 0
        ? (gananciaBrutaUnitariaEstudio / precioVigente) * 100
        : null;

    return {
      producto: prod.nombre,
      precioVigente,
      pagoTrabajador,
      gananciaPrevistaActual,
      recetaVinculada: recipeEval,
      costoMaterialesUnitario,
      costoAdicionalRecetaUnitario,
      costoTotalRecetaUnitario,
      costoDirectoConSalario,
      gananciaBrutaUnitariaEstudio,
      margenBrutoUnitarioPct,
      estadoCosteo,
      motivosEstado,
    };
  });
}

export interface StudyFilterOptions {
  fechaDesde: string;
  fechaHasta: string;
  clienteFiltro?: string;
  productoFiltro?: string;
  incluirAdicionalRecetaEnCosto?: boolean;
  fechaCorteCaja?: string;
  manualCostOverrides?: Record<string, number>;
}

/**
 * Computes full side-by-side Official vs. Study analysis without mutating any data.
 */
export function computeFinancialStudy(
  data: AppData,
  options: StudyFilterOptions
): StudyAnalysisOutput {
  const {
    fechaDesde,
    fechaHasta,
    clienteFiltro = 'Todos',
    productoFiltro = 'Todos',
    incluirAdicionalRecetaEnCosto = false,
    fechaCorteCaja,
    manualCostOverrides,
  } = options;

  const activeVentasAll = (data.ventas || []).filter(isActiveRecord);
  const activeProduccionAll = (data.produccion || []).filter(isActiveRecord);
  const activeGastosAll = (data.gastos || []).filter(isActiveRecord);

  // Filter sales & production for period + client/product
  const ventasFiltradas = activeVentasAll
    .filter((v) => v.fecha >= fechaDesde && v.fecha <= fechaHasta)
    .filter((v) => (clienteFiltro === 'Todos' ? true : v.cliente === clienteFiltro))
    .map((v) => {
      if (productoFiltro === 'Todos') return v;
      const lineas = v.lineas.filter((l) => l.producto === productoFiltro);
      return {
        ...v,
        lineas,
        importeTotal: lineas.reduce((s, l) => s + l.importe, 0),
      };
    })
    .filter((v) => v.lineas.length > 0);

  const produccionFiltrada = activeProduccionAll
    .filter((p) => p.fecha >= fechaDesde && p.fecha <= fechaHasta)
    .filter((p) => (productoFiltro === 'Todos' ? true : p.producto === productoFiltro));

  const gastosPeriodo = activeGastosAll.filter(
    (g) => g.fecha >= fechaDesde && g.fecha <= fechaHasta
  );

  // 1. Product cost profiles (apply optional local-only simulation overrides if provided)
  const rawProfiles = evaluateProductProfiles(
    data.productos || [],
    data.recetas || [],
    data.almacen || [],
    data.meta,
    fechaHasta
  );
  const profiles = rawProfiles.map((p) => {
    const overrideVal = manualCostOverrides?.[p.producto];
    if (overrideVal !== undefined && !isNaN(overrideVal) && overrideVal > 0) {
      const costoDirecto = overrideVal + (p.producto === 'Masas' ? 0 : p.pagoTrabajador);
      const gananciaEst = p.producto === 'Masas' ? 0 : p.precioVigente > 0 ? p.precioVigente - costoDirecto : null;
      return {
        ...p,
        costoMaterialesUnitario: overrideVal,
        costoAdicionalRecetaUnitario: 0,
        costoTotalRecetaUnitario: overrideVal,
        costoDirectoConSalario: costoDirecto,
        gananciaBrutaUnitariaEstudio: gananciaEst,
        margenBrutoUnitarioPct:
          gananciaEst !== null && p.precioVigente > 0 ? (gananciaEst / p.precioVigente) * 100 : null,
        estadoCosteo: 'Estimado' as CostingStatus,
        motivosEstado: ['Costo unitario simulado en estudio (no guardado en datos oficiales)'],
      };
    }
    return p;
  });
  const profileMap = new Map<string, ProductCostProfile>();
  profiles.forEach((p) => profileMap.set(p.producto, p));

  // 2. Official ProductSummary (exact official behavior: Masas excluded when Todos)
  const officialProdList =
    productoFiltro === 'Todos'
      ? (data.productos || []).filter((p) => p.nombre !== 'Masas')
      : (data.productos || []).filter((p) => p.nombre === productoFiltro && p.nombre !== 'Masas');

  const ventasSinMasas = ventasFiltradas
    .map((v) => {
      const lineas = v.lineas.filter((l) => l.producto !== 'Masas');
      return {
        ...v,
        lineas,
        importeTotal: lineas.reduce((s, l) => s + l.importe, 0),
      };
    })
    .filter((v) => v.lineas.length > 0);
  const produccionSinMasas = produccionFiltrada.filter((p) => p.producto !== 'Masas');

  const officialSummary = calculateProductSummary(
    ventasSinMasas,
    produccionSinMasas,
    data.meta,
    officialProdList
  );
  const officialByProduct = new Map(officialSummary.items.map((i) => [i.producto, i]));

  // Map linked salary expenses by loteId
  const salaryExpenseByLoteId = new Map<string, GastoItem>();
  activeGastosAll.forEach((g) => {
    if (g.loteId && g.categoria === 'Salarios') {
      salaryExpenseByLoteId.set(g.loteId, g);
    }
  });

  // All product names present in scope
  const allProdNames = Array.from(
    new Set([
      ...(data.productos || [])
        .filter((p) => productoFiltro === 'Todos' || p.nombre === productoFiltro)
        .map((p) => p.nombre),
      ...ventasFiltradas.flatMap((v) => v.lineas.map((l) => l.producto)),
      ...produccionFiltrada.map((p) => p.producto),
    ])
  ).sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));

  const productRows: ProductComparisonRow[] = [];

  allProdNames.forEach((prodName) => {
    const profile = profileMap.get(prodName);
    const unitCost =
      profile && profile.costoMaterialesUnitario !== null
        ? incluirAdicionalRecetaEnCosto && profile.costoTotalRecetaUnitario !== null
          ? profile.costoTotalRecetaUnitario
          : profile.costoMaterialesUnitario
        : null;

    const prodLotes = produccionFiltrada.filter((p) => p.producto === prodName);
    const prodObj = (data.productos || []).find((p) => p.nombre === prodName);

    let producidoBruto = 0;
    let merma = 0;
    let valorProduccionVenta = 0;
    let salariosProduccionReal = 0;
    let salariosTeoricosTarifa = 0;

    prodLotes.forEach((lote) => {
      producidoBruto += lote.cantidad;
      merma += Number(lote.merma) || 0;
      const precioFecha = prodObj ? getPrecioVigente(prodObj, lote.fecha) : 0;
      valorProduccionVenta +=
        typeof lote.costo === 'number' && lote.costo > 0 ? lote.costo : lote.cantidad * precioFecha;
      const linkedGasto = salaryExpenseByLoteId.get(lote.id);
      const pagoTarifa = getPagoPorDulce(prodName, data.meta);
      salariosTeoricosTarifa += lote.cantidad * pagoTarifa;
      salariosProduccionReal += linkedGasto ? linkedGasto.importe : lote.cantidad * pagoTarifa;
    });

    const producidoNeto = Math.max(0, producidoBruto - merma);

    let vendido = 0;
    let ingresos = 0;
    let ingresosEfectivo = 0;
    let ingresosTransferencia = 0;
    let gananciaPrevistaVentas = 0;

    ventasFiltradas.forEach((v) => {
      const isTransf = v.formaPago === 'Transferencia';
      v.lineas.forEach((l) => {
        if (l.producto !== prodName) return;
        vendido += l.cantidad;
        ingresos += l.importe;
        if (isTransf) ingresosTransferencia += l.importe;
        else ingresosEfectivo += l.importe;
        gananciaPrevistaVentas += l.cantidad * getGananciaUnidad(prodName, v.fecha, data.meta);
      });
    });

    if (producidoBruto === 0 && vendido === 0) return;

    const offRow = officialByProduct.get(prodName);
    const pagoUnit = getPagoPorDulce(prodName, data.meta);

    const costoMaterialesProducido =
      unitCost !== null ? producidoBruto * unitCost : null;
    const costoMaterialesVendido =
      unitCost !== null ? vendido * unitCost : null;
    const costoDirectoProducido =
      costoMaterialesProducido !== null ? costoMaterialesProducido + salariosProduccionReal : null;

    // For sold goods gross profit: Ingresos - Costo Materiales Vendido - Mano de Obra de unidades vendidas
    // (or 0 for Masas since Masas is an intermediate input not sold directly)
    const laborForSoldUnits = prodName === 'Masas' ? 0 : vendido * pagoUnit;
    const gananciaBrutaEstudio =
      prodName === 'Masas'
        ? 0
        : costoMaterialesVendido !== null
        ? ingresos - costoMaterialesVendido - laborForSoldUnits
        : null;

    const margenBrutoEstudioPct =
      gananciaBrutaEstudio !== null && ingresos > 0
        ? (gananciaBrutaEstudio / ingresos) * 100
        : null;

    const salariosOficial = offRow ? offRow.salarios : 0;
    const materialesOficialInverso = offRow ? offRow.materiales : 0;
    const gananciaOficialPrevista = offRow ? offRow.ganancia : gananciaPrevistaVentas;
    const margenOficialPct = offRow
      ? offRow.margen * 100
      : ingresos > 0
      ? (gananciaOficialPrevista / ingresos) * 100
      : 0;

    productRows.push({
      producto: prodName,
      estadoCosteo: profile?.estadoCosteo || 'Pendiente',
      motivosEstado: profile?.motivosEstado || ['Producto sin configuración de costos'],
      producidoBruto,
      merma,
      producidoNeto,
      vendido,
      diferenciaStockPeriodo: producidoNeto - vendido,
      valorProduccionVenta,
      ingresos,
      ingresosEfectivo,
      ingresosTransferencia,
      salariosOficial,
      materialesOficialInverso,
      gananciaOficialPrevista,
      margenOficialPct,
      costoMaterialesProducido,
      costoMaterialesVendido,
      costoDirectoProducido,
      salariosProduccionReal,
      salariosTeoricosTarifa,
      gananciaBrutaEstudio,
      margenBrutoEstudioPct,
      deltaMateriales:
        costoMaterialesVendido !== null ? costoMaterialesVendido - materialesOficialInverso : null,
      deltaGananciaBrutaVsPrevista:
        gananciaBrutaEstudio !== null ? gananciaBrutaEstudio - gananciaOficialPrevista : null,
    });
  });

  // 3. Period Summary
  const ingresosTotales = ventasFiltradas.reduce((s, v) => s + v.importeTotal, 0);
  const ingresosEfectivo = ventasFiltradas
    .filter((v) => v.formaPago !== 'Transferencia')
    .reduce((s, v) => s + v.importeTotal, 0);
  const ingresosTransferencia = ventasFiltradas
    .filter((v) => v.formaPago === 'Transferencia')
    .reduce((s, v) => s + v.importeTotal, 0);

  const dulcesRows = productRows.filter((r) => r.producto !== 'Masas');
  const masasRow = productRows.find((r) => r.producto === 'Masas');

  const unidadesProducidasDulces = dulcesRows.reduce((s, r) => s + r.producidoBruto, 0);
  const mermaTotalDulces = dulcesRows.reduce((s, r) => s + r.merma, 0);
  const unidadesNetasDulces = dulcesRows.reduce((s, r) => s + r.producidoNeto, 0);
  const unidadesProducidasMasas = masasRow ? masasRow.producidoBruto : 0;
  const unidadesVendidas = dulcesRows.reduce((s, r) => s + r.vendido, 0);
  const valorProduccionVenta = dulcesRows.reduce((s, r) => s + r.valorProduccionVenta, 0);

  const salariosProduccionDulces = dulcesRows.reduce((s, r) => s + r.salariosProduccionReal, 0);
  const salariosProduccionMasas = masasRow ? masasRow.salariosProduccionReal : 0;
  const salariosProduccionRealGastos = salariosProduccionDulces + salariosProduccionMasas;

  const officialDaily = calculateDailyOperations(ventasFiltradas, produccionFiltrada, data.meta);
  const salariosProduccionOficialDiario = officialDaily.reduce((s, d) => s + d.salarios, 0);

  // Expenses breakdown for period
  let comprasMaterialesGastos = 0;
  let salariosAdministrativosYReparto = 0;
  let salariosManualesSinOrigen = 0;
  let costosIndirectosElectricidad = 0;
  let costosIndirectosLimpieza = 0;
  let costosIndirectosOtros = 0;

  gastosPeriodo.forEach((g) => {
    if (g.categoria === 'Materias Primas' || g.categoria === 'Materiales') {
      comprasMaterialesGastos += g.importe;
    } else if (g.categoria === 'Electricidad') {
      costosIndirectosElectricidad += g.importe;
    } else if (g.categoria === 'Limpieza') {
      costosIndirectosLimpieza += g.importe;
    } else if (g.categoria === 'Otros') {
      costosIndirectosOtros += g.importe;
    } else if (g.categoria === 'Salarios') {
      if (g.generadoPor === 'Reparto' || g.tipoSalario === 'Administrador' || g.tipoSalario === 'Dueños') {
        salariosAdministrativosYReparto += g.importe;
      } else if (!g.generadoPor && !g.loteId && !g.repartoId) {
        salariosManualesSinOrigen += g.importe;
      }
    }
  });

  const costosIndirectosTotales =
    costosIndirectosElectricidad + costosIndirectosLimpieza + costosIndirectosOtros;

  // Compute known material cost coverage for sold units
  let ingresosConCostoConocido = 0;
  let ingresosSinCostoReceta = 0;
  let sumMatVendidoConocido = 0;
  let sumLaborVendidoConocido = 0;
  let hasAnyKnownSoldCost = false;
  let allSoldHaveCost = true;

  dulcesRows.forEach((r) => {
    if (r.vendido > 0) {
      if (r.costoMaterialesVendido !== null) {
        hasAnyKnownSoldCost = true;
        ingresosConCostoConocido += r.ingresos;
        sumMatVendidoConocido += r.costoMaterialesVendido;
        sumLaborVendidoConocido += r.vendido * getPagoPorDulce(r.producto, data.meta);
      } else {
        allSoldHaveCost = false;
        ingresosSinCostoReceta += r.ingresos;
      }
    }
  });

  let sumMatProducidoConocido = 0;
  let allProducedHaveCost = true;
  let hasAnyKnownProducedCost = false;
  dulcesRows.forEach((r) => {
    if (r.producidoBruto > 0) {
      if (r.costoMaterialesProducido !== null) {
        hasAnyKnownProducedCost = true;
        sumMatProducidoConocido += r.costoMaterialesProducido;
      } else {
        allProducedHaveCost = false;
      }
    }
  });

  // Note: If no sales exist at all, gross profit on sales is 0 (if all produced items known or none sold)
  const costoMaterialesVendidoEstudio =
    unidadesVendidas === 0 ? 0 : allSoldHaveCost ? sumMatVendidoConocido : hasAnyKnownSoldCost ? sumMatVendidoConocido : null;

  const costoMaterialesProducidoEstudio =
    unidadesProducidasDulces === 0
      ? 0
      : allProducedHaveCost
      ? sumMatProducidoConocido
      : hasAnyKnownProducedCost
      ? sumMatProducidoConocido
      : null;

  // Gross profit on sold products (only strictly valid if all sold products have known cost,
  // or partial on covered revenue if some are missing — we expose exact null when incomplete if desired,
  // or compute strictly when allSoldHaveCost is true; wait: better to compute partial ONLY clearly flagged via coverage!)
  const gananciaBrutaEstudio =
    unidadesVendidas === 0
      ? 0
      : allSoldHaveCost
      ? ingresosTotales - sumMatVendidoConocido - sumLaborVendidoConocido
      : null;

  const margenBrutoEstudioPct =
    gananciaBrutaEstudio !== null && ingresosTotales > 0
      ? (gananciaBrutaEstudio / ingresosTotales) * 100
      : null;

  const gananciaNetaOperativaEstudio =
    gananciaBrutaEstudio !== null ? gananciaBrutaEstudio - costosIndirectosTotales : null;

  const margenNetoOperativoEstudioPct =
    gananciaNetaOperativaEstudio !== null && ingresosTotales > 0
      ? (gananciaNetaOperativaEstudio / ingresosTotales) * 100
      : null;

  const adminGastosPagados = gastosPeriodo
    .filter((g) => g.categoria === 'Salarios' && g.tipoSalario === 'Administrador')
    .reduce((s, g) => s + g.importe, 0);

  const gananciaNetaFinalTrasAdminEstudio =
    gananciaNetaOperativaEstudio !== null
      ? gananciaNetaOperativaEstudio - adminGastosPagados
      : null;

  const coberturaCosteoPct =
    ingresosTotales > 0 ? (ingresosConCostoConocido / ingresosTotales) * 100 : allProducedHaveCost ? 100 : 0;

  const summary: PeriodComparisonSummary = {
    ingresosTotales,
    ingresosEfectivo,
    ingresosTransferencia,
    unidadesProducidasDulces,
    mermaTotalDulces,
    unidadesNetasDulces,
    unidadesProducidasMasas,
    unidadesVendidas,
    valorProduccionVenta,
    materialesOficialInverso: officialSummary.total.materiales,
    costoMaterialesVendidoEstudio,
    costoMaterialesProducidoEstudio,
    comprasMaterialesGastos,
    productosConCostoCompleto: dulcesRows.filter((r) => r.estadoCosteo === 'Real').length,
    productosConCostoEstimado: dulcesRows.filter((r) => r.estadoCosteo === 'Estimado').length,
    productosConCostoPendiente: dulcesRows.filter(
      (r) => r.estadoCosteo === 'Pendiente' || r.estadoCosteo === 'Incompleto'
    ).length,
    salariosProduccionOficialPanel: officialSummary.total.salarios,
    salariosProduccionOficialDiario,
    salariosProduccionRealGastos,
    salariosProduccionDulces,
    salariosProduccionMasas,
    salariosAdministrativosYReparto,
    salariosManualesSinOrigen,
    costosIndirectosElectricidad,
    costosIndirectosLimpieza,
    costosIndirectosOtros,
    costosIndirectosTotales,
    gananciaOficialPrevista: officialSummary.total.ganancia,
    margenOficialPct: officialSummary.total.margen * 100,
    gananciaBrutaEstudio,
    margenBrutoEstudioPct,
    gananciaNetaOperativaEstudio,
    margenNetoOperativoEstudioPct,
    gananciaNetaFinalTrasAdminEstudio,
    ingresosConCostoConocido,
    ingresosSinCostoReceta,
    coberturaCosteoPct,
  };

  // 4. Daily Comparison Rows
  const datesSet = new Set<string>();
  ventasFiltradas.forEach((v) => datesSet.add(v.fecha));
  produccionFiltrada.forEach((p) => datesSet.add(p.fecha));
  const sortedDates = Array.from(datesSet).sort();

  const officialDailyMap = new Map(officialDaily.map((d) => [d.fecha, d]));
  const dailyRows: DailyComparisonRow[] = sortedDates.map((fecha) => {
    const offDay = officialDailyMap.get(fecha);
    const dObj = new Date(fecha + 'T12:00:00');
    const diaNombre = DIAS_SEMANA[dObj.getDay()] || '';

    const vDia = ventasFiltradas.filter((v) => v.fecha === fecha);
    const pDia = produccionFiltrada.filter((p) => p.fecha === fecha);
    const gDia = gastosPeriodo.filter((g) => g.fecha === fecha);

    let unidProducidas = 0;
    let merma = 0;
    let salariosDulces = 0;
    let salariosMasas = 0;
    let matProdSum = 0;
    let hasProdMissingCost = false;

    pDia.forEach((p) => {
      const linked = salaryExpenseByLoteId.get(p.id);
      const sal = linked ? linked.importe : p.cantidad * getPagoPorDulce(p.producto, data.meta);
      if (p.producto === 'Masas') {
        salariosMasas += sal;
      } else {
        unidProducidas += p.cantidad;
        merma += Number(p.merma) || 0;
        salariosDulces += sal;
        const prof = profileMap.get(p.producto);
        const uCost =
          prof && prof.costoMaterialesUnitario !== null
            ? incluirAdicionalRecetaEnCosto && prof.costoTotalRecetaUnitario !== null
              ? prof.costoTotalRecetaUnitario
              : prof.costoMaterialesUnitario
            : null;
        if (uCost === null) hasProdMissingCost = true;
        else matProdSum += p.cantidad * uCost;
      }
    });

    let unidVendidas = 0;
    let ingresos = 0;
    let ingresosEf = 0;
    let ingresosTr = 0;
    let matVendSum = 0;
    let laborVendSum = 0;
    let hasSaleMissingCost = false;

    vDia.forEach((v) => {
      const isTr = v.formaPago === 'Transferencia';
      v.lineas.forEach((l) => {
        if (l.producto === 'Masas') return;
        unidVendidas += l.cantidad;
        ingresos += l.importe;
        if (isTr) ingresosTr += l.importe;
        else ingresosEf += l.importe;
        laborVendSum += l.cantidad * getPagoPorDulce(l.producto, data.meta);
        const prof = profileMap.get(l.producto);
        const uCost =
          prof && prof.costoMaterialesUnitario !== null
            ? incluirAdicionalRecetaEnCosto && prof.costoTotalRecetaUnitario !== null
              ? prof.costoTotalRecetaUnitario
              : prof.costoMaterialesUnitario
            : null;
        if (uCost === null) hasSaleMissingCost = true;
        else matVendSum += l.cantidad * uCost;
      });
    });

    const gastosIndirectosDia = gDia
      .filter((g) => g.categoria === 'Electricidad' || g.categoria === 'Limpieza' || g.categoria === 'Otros')
      .reduce((s, g) => s + g.importe, 0);

    const costoMatVendDia = unidVendidas === 0 ? 0 : hasSaleMissingCost ? null : matVendSum;
    const costoMatProdDia = unidProducidas === 0 ? 0 : hasProdMissingCost ? null : matProdSum;
    const gananciaBrutaDia =
      unidVendidas === 0
        ? 0
        : costoMatVendDia !== null
        ? ingresos - costoMatVendDia - laborVendSum
        : null;
    const gananciaNetaDia =
      gananciaBrutaDia !== null ? gananciaBrutaDia - gastosIndirectosDia : null;

    return {
      fecha,
      diaNombre,
      unidProducidas,
      merma,
      unidVendidas,
      ingresos,
      ingresosEfectivo: ingresosEf,
      ingresosTransferencia: ingresosTr,
      salariosOficialConMasas: offDay ? offDay.salarios : salariosDulces + salariosMasas,
      materialesOficialInverso: offDay ? offDay.materiales : 0,
      gananciaOficialPrevista: offDay ? offDay.ganancia : 0,
      salariosDulces,
      salariosMasas,
      costoMaterialesVendidoEstudio: costoMatVendDia,
      costoMaterialesProducidoEstudio: costoMatProdDia,
      gastosIndirectosDia,
      gananciaBrutaEstudio: gananciaBrutaDia,
      gananciaNetaEstudio: gananciaNetaDia,
    };
  });

  // 5. Cash Comparison (Oficial vs Estudio)
  const cashEndDate = fechaCorteCaja || new Date().toISOString().slice(0, 10);
  const officialCash = calculateDailyCashHistory(data.caja, data.ventas, data.gastos, cashEndDate);
  const saldoFinalOficial =
    officialCash.rows.length > 0
      ? officialCash.rows[officialCash.rows.length - 1].saldoFinal
      : data.caja.saldoInicial;

  const cashStartDate = data.caja.fechaInicio;
  const ventasCajaPeriod = activeVentasAll.filter(
    (v) => v.fecha >= cashStartDate && v.fecha <= cashEndDate
  );
  const gastosCajaPeriod = activeGastosAll.filter(
    (g) => g.fecha >= cashStartDate && g.fecha <= cashEndDate
  );

  const ventasEfectivoEstudio = ventasCajaPeriod
    .filter((v) => v.formaPago !== 'Transferencia')
    .reduce((s, v) => s + v.importeTotal, 0);
  const ventasTransferenciaFueraCaja = ventasCajaPeriod
    .filter((v) => v.formaPago === 'Transferencia')
    .reduce((s, v) => s + v.importeTotal, 0);

  const gastosEfectivoList = gastosCajaPeriod.filter(
    (g) => g.formaPago === 'Efectivo' || !g.formaPago
  );
  const gastosEfectivoConOtrosEstudio = gastosEfectivoList.reduce((s, g) => s + g.importe, 0);
  const gastosOtrosEfectivoOmitidos = gastosEfectivoList
    .filter((g) => g.categoria === 'Otros')
    .reduce((s, g) => s + g.importe, 0);
  const gastosTransferenciaFueraCaja = gastosCajaPeriod
    .filter((g) => g.formaPago === 'Banco/Transferencia')
    .reduce((s, g) => s + g.importe, 0);

  const saldoFinalEstudio =
    data.caja.saldoInicial + ventasEfectivoEstudio - gastosEfectivoConOtrosEstudio;

  const cashComparison: CashComparisonResult = {
    fechaInicio: cashStartDate,
    fechaCorte: cashEndDate,
    saldoInicial: data.caja.saldoInicial,
    ventasCajaOficial: officialCash.totales.ventas,
    gastosCajaOficial: officialCash.totales.totalGastos,
    saldoFinalOficial,
    ventasEfectivoEstudio,
    ventasTransferenciaFueraCaja,
    gastosEfectivoConOtrosEstudio,
    gastosOtrosEfectivoOmitidos,
    gastosTransferenciaFueraCaja,
    saldoFinalEstudio,
    diferenciaSaldo: saldoFinalEstudio - saldoFinalOficial,
  };

  // 6. Reparto Comparison
  const fondoPct = data.meta.reparto?.fondoPct ?? 0.3;
  const adminPct = data.meta.reparto?.administradorPct ?? 0.2;
  const numDuenos = (data.meta.reparto?.duenos ?? ['Tatao', 'Carlos']).length;

  const repartoRows: RepartoComparisonRow[] = (data.repartos || [])
    .filter(isActiveRecord)
    .map((r: RepartoSemanal) => {
      const weekSales = activeVentasAll.filter((v) => v.fecha >= r.desde && v.fecha <= r.hasta);
      const weekGastos = activeGastosAll.filter((g) => g.fecha >= r.desde && g.fecha <= r.hasta);

      let ganOficial = r.ganancia;
      let adminOficial = r.administrador;
      let duenoOficial = r.tatao;
      if (r.estado === 'Pendiente') {
        let dynG = 0;
        weekSales.forEach((v) =>
          v.lineas.forEach((l) => {
            dynG += l.cantidad * getGananciaUnidad(l.producto, v.fecha, data.meta);
          })
        );
        const calcOff = calculateReparto(dynG, fondoPct, adminPct, numDuenos);
        ganOficial = dynG;
        adminOficial = calcOff.administrador;
        duenoOficial = calcOff.cadaDueno;
      }

      let weekIng = 0;
      let weekMat = 0;
      let weekLab = 0;
      let weekComplete = true;

      weekSales.forEach((v) => {
        v.lineas.forEach((l) => {
          if (l.producto === 'Masas') return;
          weekIng += l.importe;
          weekLab += l.cantidad * getPagoPorDulce(l.producto, data.meta);
          const prof = profileMap.get(l.producto);
          const uCost =
            prof && prof.costoMaterialesUnitario !== null
              ? incluirAdicionalRecetaEnCosto && prof.costoTotalRecetaUnitario !== null
                ? prof.costoTotalRecetaUnitario
                : prof.costoMaterialesUnitario
              : null;
          if (uCost === null) weekComplete = false;
          else weekMat += l.cantidad * uCost;
        });
      });

      const weekIndirects = weekGastos
        .filter((g) => g.categoria === 'Electricidad' || g.categoria === 'Limpieza' || g.categoria === 'Otros')
        .reduce((s, g) => s + g.importe, 0);

      const ganBrutaEst = weekComplete ? weekIng - weekMat - weekLab : null;
      const ganNetaEst = ganBrutaEst !== null ? ganBrutaEst - weekIndirects : null;
      const calcEst = ganNetaEst !== null ? calculateReparto(ganNetaEst, fondoPct, adminPct, numDuenos) : null;

      return {
        id: r.id,
        desde: r.desde,
        hasta: r.hasta,
        estado: r.estado,
        gananciaOficial: ganOficial,
        adminOficial,
        duenoOficial,
        gananciaBrutaEstudio: ganBrutaEst,
        gananciaNetaEstudio: ganNetaEst,
        adminEstudioNeto: calcEst ? calcEst.administrador : null,
        duenoEstudioNeto: calcEst ? calcEst.cadaDueno : null,
        deltaGanancia: ganNetaEst !== null ? ganNetaEst - ganOficial : null,
      };
    });

  // 7. Live Audit Findings
  const findings: FinancialAuditFinding[] = [];

  if (salariosProduccionMasas > 0) {
    findings.push({
      id: 'find-masas-mismatch',
      severidad: 'alta',
      categoria: 'Mano de Obra',
      titulo: 'Salarios de Masas incluidos en Detalle Diario pero excluidos en Resumen por Producto',
      detalle: `En el período hay salarios de producción de Masas por ${salariosProduccionMasas.toFixed(2)}. El Resumen por Producto los omite, mientras Detalle Diario los suma en Salarios y los resta en Materiales.`,
      impactoNumerico: salariosProduccionMasas,
    });
  }

  const pendingCostProds = profiles.filter(
    (p) => p.producto !== 'Masas' && (p.estadoCosteo === 'Pendiente' || p.estadoCosteo === 'Incompleto')
  );
  if (pendingCostProds.length > 0) {
    findings.push({
      id: 'find-pending-recipes',
      severidad: 'alta',
      categoria: 'Costos',
      titulo: `${pendingCostProds.length} producto(s) sin receta completa para calcular costo real`,
      detalle: `Faltan recetas o datos completos para: ${pendingCostProds.map((p) => p.producto).join(', ')}. Mientras falten, la ganancia bruta/neta efectiva total del período queda marcada como incompleta (${coberturaCosteoPct.toFixed(1)}% de ingresos cubiertos).`,
      impactoNumerico: ingresosSinCostoReceta,
    });
  }

  const estimatedProds = profiles.filter((p) => p.estadoCosteo === 'Estimado');
  if (estimatedProds.length > 0) {
    findings.push({
      id: 'find-estimated-recipes',
      severidad: 'media',
      categoria: 'Costos',
      titulo: `${estimatedProds.length} producto(s) con costo estimado por material agotado o heredado`,
      detalle: `${estimatedProds.map((p) => `${p.producto} (${p.motivosEstado[0] || 'Estimado'})`).join(' • ')}. Se muestran marcados como Estimado y no como costo real confirmado.`,
    });
  }

  if (valorProduccionVenta > 0) {
    findings.push({
      id: 'find-prod-cost-label',
      severidad: 'media',
      categoria: 'Producción',
      titulo: 'El campo "Costo" en Producción representa Valor de Venta, no Costo de Producción',
      detalle: `Los lotes de dulces del período suman ${valorProduccionVenta.toFixed(2)} a precio de venta vigente, lo cual no equivale al costo de ingredientes más mano de obra.`,
      impactoNumerico: valorProduccionVenta,
    });
  }

  if (cashComparison.gastosOtrosEfectivoOmitidos > 0 || cashComparison.ventasTransferenciaFueraCaja > 0) {
    findings.push({
      id: 'find-cash-delta',
      severidad: cashComparison.diferenciaSaldo !== 0 ? 'alta' : 'info',
      categoria: 'Caja',
      titulo: 'Diferencias entre Arqueo Oficial y Efectivo Real en Caja',
      detalle: `Gastos categoría "Otros" en efectivo omitidos en el cálculo oficial de caja: ${cashComparison.gastosOtrosEfectivoOmitidos.toFixed(2)}. Ventas por transferencia excluidas del efectivo físico: ${cashComparison.ventasTransferenciaFueraCaja.toFixed(2)}.`,
      impactoNumerico: cashComparison.diferenciaSaldo,
    });
  }

  if (salariosManualesSinOrigen > 0) {
    findings.push({
      id: 'find-manual-salaries',
      severidad: 'media',
      categoria: 'Mano de Obra',
      titulo: 'Salarios manuales sin referencia de lote ni reparto',
      detalle: `Existen salarios manuales registrados por ${salariosManualesSinOrigen.toFixed(2)} sin vínculo loteId/repartoId; conviene verificar que no dupliquen pagos automáticos.`,
      impactoNumerico: salariosManualesSinOrigen,
    });
  }

  if (mermaTotalDulces > 0) {
    findings.push({
      id: 'find-mermas',
      severidad: 'info',
      categoria: 'Producción',
      titulo: 'Mermas registradas en el período',
      detalle: `Se registraron ${mermaTotalDulces} unidades de merma sobre ${unidadesProducidasDulces} producidas, dejando ${unidadesNetasDulces} unidades netas aprovechables.`,
      impactoNumerico: mermaTotalDulces,
    });
  }

  const twoAccountReconciliation = buildTwoAccountReconciliation(
    data,
    activeVentasAll,
    activeGastosAll,
    ventasFiltradas,
    gastosPeriodo,
    cashStartDate,
    cashEndDate,
    fechaDesde,
    fechaHasta,
    saldoFinalOficial
  );

  const conceptualAccounting = buildConceptualAccountingPreview(
    fechaDesde,
    fechaHasta,
    ventasFiltradas,
    gastosPeriodo,
    summary
  );

  // 9. Panel Estudio (mismas tablas del Panel: Resumen por Producto y Reparto con costo real de recetas sobre unidades producidas, antes de indirectos)
  const duenosList = data.meta.reparto?.duenos ?? ['Tatao', 'Carlos'];
  const prodActivoMap = new Map<string, boolean>(
    (data.productos || []).map((p) => [p.nombre, p.activo !== false])
  );

  const panelItems: StudyPanelProductRow[] = dulcesRows
    .filter((r) => r.producidoBruto > 0 || r.vendido > 0)
    .map((r) => {
      const prof = profileMap.get(r.producto);
      const unitCost =
        prof && prof.costoMaterialesUnitario !== null
          ? incluirAdicionalRecetaEnCosto && prof.costoTotalRecetaUnitario !== null
            ? prof.costoTotalRecetaUnitario
            : prof.costoMaterialesUnitario
          : null;
      const activo = prodActivoMap.get(r.producto) ?? true;
      const materiales = r.costoMaterialesProducido;
      const ganancia = materiales !== null ? r.ingresos - r.salariosProduccionReal - materiales : null;
      const margen = ganancia !== null ? (r.ingresos > 0 ? ganancia / r.ingresos : 0) : null;
      return {
        producto: r.producto,
        activo,
        estadoCosteo: r.estadoCosteo,
        motivosEstado: r.motivosEstado,
        recetaNombre: prof?.recetaVinculada?.recetaNombre || null,
        costoMaterialUnitario: unitCost,
        producido: r.producidoBruto,
        merma: r.merma,
        vendido: r.vendido,
        ingresos: r.ingresos,
        salarios: r.salariosProduccionReal,
        materiales,
        ganancia,
        margen,
        diferencia: r.producidoBruto - r.vendido,
      };
    });

  const panelCostedItems = panelItems.filter((i) => i.materiales !== null && i.ganancia !== null);
  const panelPendingItems = panelItems.filter((i) => i.materiales === null || i.ganancia === null);
  const productosPendientes = panelPendingItems.map((i) =>
    i.activo ? i.producto : `${i.producto} (inactivo)`
  );

  const panelTotProducido = panelCostedItems.reduce((s, i) => s + i.producido, 0);
  const panelTotVendido = panelCostedItems.reduce((s, i) => s + i.vendido, 0);
  const panelTotIngresos = panelCostedItems.reduce((s, i) => s + i.ingresos, 0);
  const panelTotSalarios = panelCostedItems.reduce((s, i) => s + i.salarios, 0);
  const panelTotMateriales = panelCostedItems.reduce((s, i) => s + (i.materiales || 0), 0);
  const panelTotGanancia = panelCostedItems.reduce((s, i) => s + (i.ganancia || 0), 0);
  const panelTotMargen = panelTotIngresos > 0 ? panelTotGanancia / panelTotIngresos : 0;
  const panelTotDiferencia = panelTotProducido - panelTotVendido;

  const panelRepartoCalc = calculateReparto(panelTotGanancia, fondoPct, adminPct, duenosList.length);

  const panelEstudio: StudyPanelSummary = {
    items: panelItems,
    total: {
      producido: panelTotProducido,
      vendido: panelTotVendido,
      ingresos: panelTotIngresos,
      salarios: panelTotSalarios,
      materiales: panelTotMateriales,
      ganancia: panelTotGanancia,
      margen: panelTotMargen,
      diferencia: panelTotDiferencia,
      parcial: panelPendingItems.length > 0,
      productosPendientes,
    },
    reparto: {
      ganancia: panelRepartoCalc.ganancia,
      fondoPct,
      fondo: panelRepartoCalc.fondo,
      queda: panelRepartoCalc.queda,
      administradorPct: adminPct,
      administrador: panelRepartoCalc.administrador,
      paraDuenos: panelRepartoCalc.paraDuenos,
      numDuenos: duenosList.length,
      duenos: duenosList,
      cadaDueno: panelRepartoCalc.cadaDueno,
      parcial: panelPendingItems.length > 0,
      productosPendientes,
    },
  };

  return {
    profiles,
    productRows,
    summary,
    panelEstudio,
    dailyRows,
    cashComparison,
    twoAccountReconciliation,
    repartoRows,
    findings,
    conceptualAccounting,
  };
}

export function buildTwoAccountReconciliation(
  data: AppData,
  activeVentasAll: VentaVale[],
  activeGastosAll: GastoItem[],
  ventasPeriodo: VentaVale[],
  gastosPeriodo: GastoItem[],
  cashStartDate: string,
  cashEndDate: string,
  fechaDesde: string,
  fechaHasta: string,
  saldoFinalOficialCaja: number
): TwoAccountReconciliation {
  const ventasAcum = activeVentasAll.filter(
    (v) => v.fecha >= cashStartDate && v.fecha <= cashEndDate
  );
  const gastosAcum = activeGastosAll.filter(
    (g) => g.fecha >= cashStartDate && g.fecha <= cashEndDate
  );

  const acumEntEf = ventasAcum
    .filter((v) => v.formaPago !== 'Transferencia')
    .reduce((s, v) => s + v.importeTotal, 0);
  const acumSalEf = gastosAcum
    .filter((g) => g.formaPago === 'Efectivo' || !g.formaPago)
    .reduce((s, g) => s + g.importe, 0);
  const acumFlujoEf = acumEntEf - acumSalEf;
  const acumSaldoFinalEf = data.caja.saldoInicial + acumFlujoEf;

  const acumEntBank = ventasAcum
    .filter((v) => v.formaPago === 'Transferencia')
    .reduce((s, v) => s + v.importeTotal, 0);
  const acumSalBank = gastosAcum
    .filter((g) => g.formaPago === 'Banco/Transferencia')
    .reduce((s, g) => s + g.importe, 0);
  const acumFlujoBank = acumEntBank - acumSalBank;

  const perEntEf = ventasPeriodo
    .filter((v) => v.formaPago !== 'Transferencia')
    .reduce((s, v) => s + v.importeTotal, 0);
  const perSalEf = gastosPeriodo
    .filter((g) => g.formaPago === 'Efectivo' || !g.formaPago)
    .reduce((s, g) => s + g.importe, 0);

  const perEntBank = ventasPeriodo
    .filter((v) => v.formaPago === 'Transferencia')
    .reduce((s, v) => s + v.importeTotal, 0);
  const perSalBank = gastosPeriodo
    .filter((g) => g.formaPago === 'Banco/Transferencia')
    .reduce((s, g) => s + g.importe, 0);

  return {
    acumulado: {
      fechaInicio: cashStartDate,
      fechaCorte: cashEndDate,
      cajaEfectivo: {
        cuenta: 'Caja Física (Efectivo)',
        saldoInicial: data.caja.saldoInicial,
        entradasVentas: acumEntEf,
        salidasGastos: acumSalEf,
        flujoNeto: acumFlujoEf,
        saldoFinal: acumSaldoFinalEf,
      },
      cuentaBancaria: {
        cuenta: 'Cuenta Bancaria / Transferencias',
        saldoInicial: 0,
        entradasVentas: acumEntBank,
        salidasGastos: acumSalBank,
        flujoNeto: acumFlujoBank,
        saldoFinal: acumFlujoBank,
      },
      saldoConsolidadoTotal: acumSaldoFinalEf + acumFlujoBank,
      ventasTotales: acumEntEf + acumEntBank,
      gastosTotales: acumSalEf + acumSalBank,
      saldoFinalOficialCaja,
      diferenciaCajaVsOficial: acumSaldoFinalEf - saldoFinalOficialCaja,
    },
    periodo: {
      fechaDesde,
      fechaHasta,
      cajaEfectivo: {
        cuenta: 'Caja Física (Efectivo)',
        entradasVentas: perEntEf,
        salidasGastos: perSalEf,
        flujoNeto: perEntEf - perSalEf,
      },
      cuentaBancaria: {
        cuenta: 'Cuenta Bancaria / Transferencias',
        entradasVentas: perEntBank,
        salidasGastos: perSalBank,
        flujoNeto: perEntBank - perSalBank,
      },
      flujoNetoConsolidado: (perEntEf - perSalEf) + (perEntBank - perSalBank),
    },
  };
}

export function buildConceptualAccountingPreview(
  fechaDesde: string,
  fechaHasta: string,
  ventasPeriodo: VentaVale[],
  gastosPeriodo: GastoItem[],
  summary: PeriodComparisonSummary
): ConceptualAccountingPreview {
  const planCuentas: PlanCuentaItem[] = [
    { codigo: '101', nombre: 'Caja Física (Efectivo)', tipo: 'Activo', naturaleza: 'Deudora', fuenteEnSistema: 'Caja / Ventas Efectivo / Gastos Efectivo' },
    { codigo: '102', nombre: 'Cuenta Bancaria / Transferencias', tipo: 'Activo', naturaleza: 'Deudora', fuenteEnSistema: 'Ventas Transferencia / Gastos Banco' },
    { codigo: '110', nombre: 'Inventario de Materias Primas', tipo: 'Activo', naturaleza: 'Deudora', fuenteEnSistema: 'Almacén / Compras y Consumo Recetas' },
    { codigo: '201', nombre: 'Salarios y Repartos por Pagar', tipo: 'Pasivo', naturaleza: 'Acreedora', fuenteEnSistema: 'Repartos Pendientes / Devengos' },
    { codigo: '301', nombre: 'Patrimonio / Fondo del Negocio', tipo: 'Patrimonio', naturaleza: 'Acreedora', fuenteEnSistema: 'Saldo Inicial Caja + 30% Fondo Reparto' },
    { codigo: '401', nombre: 'Ingresos por Ventas', tipo: 'Ingreso', naturaleza: 'Acreedora', fuenteEnSistema: 'Vales de Venta Activos' },
    { codigo: '501', nombre: 'Costo de Materias Primas Vendidas', tipo: 'Costo', naturaleza: 'Deudora', fuenteEnSistema: 'Recetas × Cantidades Vendidas' },
    { codigo: '502', nombre: 'Mano de Obra Directa de Producción', tipo: 'Costo', naturaleza: 'Deudora', fuenteEnSistema: 'Gastos Salarios Producción (Lotes)' },
    { codigo: '503', nombre: 'Costos Indirectos Operativos', tipo: 'Gasto', naturaleza: 'Deudora', fuenteEnSistema: 'Electricidad, Limpieza, Otros' },
    { codigo: '504', nombre: 'Salarios Administrativos y Reparto', tipo: 'Gasto', naturaleza: 'Deudora', fuenteEnSistema: 'Pagos Admin y Reparto' },
  ];

  const cuentaByCode = new Map(planCuentas.map((c) => [c.codigo, c]));

  const matrizMapeo = [
    {
      operacion: 'Venta al contado (Efectivo)',
      cuentaDebe: '101 Caja Física (Efectivo)',
      cuentaHaber: '401 Ingresos por Ventas',
      observacion: 'Ingresa solo a caja física, nunca suma transferencias.',
    },
    {
      operacion: 'Venta por Transferencia',
      cuentaDebe: '102 Cuenta Bancaria / Transferencias',
      cuentaHaber: '401 Ingresos por Ventas',
      observacion: 'Acredita cuenta bancaria sin alterar arqueo de efectivo.',
    },
    {
      operacion: 'Compra de Materias Primas / Materiales',
      cuentaDebe: '110 Inventario de Materias Primas',
      cuentaHaber: '101 Caja / 102 Banco',
      observacion: 'Capitaliza entrada de inventario antes del consumo.',
    },
    {
      operacion: 'Consumo teórico de Recetas en Ventas',
      cuentaDebe: '501 Costo de Materias Primas Vendidas',
      cuentaHaber: '110 Inventario de Materias Primas',
      observacion: 'Solo se asienta cuando el costo por receta es conocido.',
    },
    {
      operacion: 'Pago de Salarios de Producción (Lotes)',
      cuentaDebe: '502 Mano de Obra Directa de Producción',
      cuentaHaber: '101 Caja / 102 Banco',
      observacion: 'Vinculado a loteId de producción.',
    },
    {
      operacion: 'Gastos Indirectos (Electricidad, Limpieza, Otros)',
      cuentaDebe: '503 Costos Indirectos Operativos',
      cuentaHaber: '101 Caja / 102 Banco',
      observacion: 'Incluye categoría Otros según medio de pago.',
    },
    {
      operacion: 'Pago de Administrador y Reparto de Dueños',
      cuentaDebe: '504 Salarios Administrativos y Reparto',
      cuentaHaber: '101 Caja / 102 Banco',
      observacion: 'Vinculado a repartoId semanal.',
    },
  ];

  const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

  const ventasEfec = round2(
    ventasPeriodo.filter((v) => v.formaPago !== 'Transferencia').reduce((s, v) => s + v.importeTotal, 0)
  );
  const ventasTrans = round2(
    ventasPeriodo.filter((v) => v.formaPago === 'Transferencia').reduce((s, v) => s + v.importeTotal, 0)
  );

  const splitPago = (items: GastoItem[]) => {
    const ef = round2(items.filter((g) => g.formaPago === 'Efectivo' || !g.formaPago).reduce((s, g) => s + g.importe, 0));
    const bk = round2(items.filter((g) => g.formaPago === 'Banco/Transferencia').reduce((s, g) => s + g.importe, 0));
    return { ef, bk, total: round2(ef + bk) };
  };

  const compras = splitPago(gastosPeriodo.filter((g) => g.categoria === 'Materias Primas' || g.categoria === 'Materiales'));
  const salariosProd = splitPago(
    gastosPeriodo.filter(
      (g) =>
        g.categoria === 'Salarios' &&
        g.generadoPor !== 'Reparto' &&
        g.tipoSalario !== 'Administrador' &&
        g.tipoSalario !== 'Dueños'
    )
  );
  const indirectos = splitPago(
    gastosPeriodo.filter(
      (g) => g.categoria === 'Electricidad' || g.categoria === 'Limpieza' || g.categoria === 'Otros'
    )
  );
  const adminReparto = splitPago(
    gastosPeriodo.filter(
      (g) =>
        g.categoria === 'Salarios' &&
        (g.generadoPor === 'Reparto' || g.tipoSalario === 'Administrador' || g.tipoSalario === 'Dueños')
    )
  );

  const asientosPeriodo: AsientoConceptual[] = [];
  const pushAsiento = (
    id: string,
    referencia: string,
    concepto: string,
    origen: string,
    lineasRaw: { code: string; debe?: number; haber?: number }[]
  ) => {
    const lineas: AsientoLineaConceptual[] = lineasRaw
      .filter((l) => (l.debe || 0) > 0 || (l.haber || 0) > 0)
      .map((l) => ({
        codigoCuenta: l.code,
        nombreCuenta: cuentaByCode.get(l.code)?.nombre || l.code,
        debe: round2(l.debe || 0),
        haber: round2(l.haber || 0),
      }));
    if (lineas.length === 0) return;
    const totalDebe = round2(lineas.reduce((s, l) => s + l.debe, 0));
    const totalHaber = round2(lineas.reduce((s, l) => s + l.haber, 0));
    asientosPeriodo.push({ id, referencia, concepto, origen, lineas, totalDebe, totalHaber });
  };

  if (ventasEfec > 0) {
    pushAsiento('as-01', 'AS-01', 'Ventas cobradas en efectivo del período', 'Ventas (Efectivo)', [
      { code: '101', debe: ventasEfec },
      { code: '401', haber: ventasEfec },
    ]);
  }
  if (ventasTrans > 0) {
    pushAsiento('as-02', 'AS-02', 'Ventas cobradas por transferencia bancaria', 'Ventas (Transferencia)', [
      { code: '102', debe: ventasTrans },
      { code: '401', haber: ventasTrans },
    ]);
  }
  if (compras.total > 0) {
    pushAsiento('as-03', 'AS-03', 'Compras de materias primas y materiales', 'Gastos (MP / Materiales)', [
      { code: '110', debe: compras.total },
      { code: '101', haber: compras.ef },
      { code: '102', haber: compras.bk },
    ]);
  }
  if (salariosProd.total > 0) {
    pushAsiento('as-04', 'AS-04', 'Mano de obra pagada de producción', 'Gastos (Salarios Prod.)', [
      { code: '502', debe: salariosProd.total },
      { code: '101', haber: salariosProd.ef },
      { code: '102', haber: salariosProd.bk },
    ]);
  }
  if (indirectos.total > 0) {
    pushAsiento('as-05', 'AS-05', 'Costos indirectos operativos (Electricidad, Limpieza, Otros)', 'Gastos Indirectos', [
      { code: '503', debe: indirectos.total },
      { code: '101', haber: indirectos.ef },
      { code: '102', haber: indirectos.bk },
    ]);
  }
  if (adminReparto.total > 0) {
    pushAsiento('as-06', 'AS-06', 'Pagos de administración y reparto a socios', 'Reparto / Admin', [
      { code: '504', debe: adminReparto.total },
      { code: '101', haber: adminReparto.ef },
      { code: '102', haber: adminReparto.bk },
    ]);
  }
  const costoMatConocido =
    summary.costoMaterialesVendidoEstudio !== null && summary.costoMaterialesVendidoEstudio > 0
      ? round2(summary.costoMaterialesVendidoEstudio)
      : 0;
  if (costoMatConocido > 0) {
    pushAsiento(
      'as-07',
      'AS-07',
      'Reconocimiento de costo de materias primas en unidades vendidas (según recetas)',
      'Estudio Costeo Recetas',
      [
        { code: '501', debe: costoMatConocido },
        { code: '110', haber: costoMatConocido },
      ]
    );
  }

  const aggMap = new Map<string, { debe: number; haber: number }>();
  asientosPeriodo.forEach((a) => {
    a.lineas.forEach((l) => {
      const prev = aggMap.get(l.codigoCuenta) || { debe: 0, haber: 0 };
      prev.debe = round2(prev.debe + l.debe);
      prev.haber = round2(prev.haber + l.haber);
      aggMap.set(l.codigoCuenta, prev);
    });
  });

  const balanceComprobacion: BalanceComprobacionRow[] = planCuentas
    .filter((c) => aggMap.has(c.codigo))
    .map((c) => {
      const sums = aggMap.get(c.codigo)!;
      const saldo = c.naturaleza === 'Deudora' ? round2(sums.debe - sums.haber) : round2(sums.haber - sums.debe);
      return {
        codigo: c.codigo,
        nombre: c.nombre,
        tipo: c.tipo,
        debe: sums.debe,
        haber: sums.haber,
        saldo,
      };
    });

  const totalDebe = round2(balanceComprobacion.reduce((s, r) => s + r.debe, 0));
  const totalHaber = round2(balanceComprobacion.reduce((s, r) => s + r.haber, 0));

  return {
    soloLectura: true,
    fechaDesde,
    fechaHasta,
    planCuentas,
    matrizMapeo,
    asientosPeriodo,
    balanceComprobacion,
    totalDebe,
    totalHaber,
    cuadrado: Math.abs(totalDebe - totalHaber) < 0.01,
    prerequisitosActivacion: [
      'Completar 100% de recetas activas con unidades compatibles y precios vigentes en Almacén.',
      'Definir saldo inicial de Cuenta Bancaria / Transferencias y registrar traspasos Caja ↔ Banco.',
      'Mantener trazabilidad obligatoria de loteId/repartoId en pagos de salarios y comprobantes en compras.',
      'Aprobar cierre contable de período para habilitar Libro Diario persistente sin alterar datos históricos.',
    ],
  };
}
