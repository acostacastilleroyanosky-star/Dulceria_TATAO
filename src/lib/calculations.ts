import { Producto, MetaConfig, VentaVale, ProduccionLote, GastoItem, CajaConfig, RepartoSemanal, JustificacionDiferencia, AlmacenItem, Receta, EstadoRegistro } from '../types';

/**
 * Legacy records without estadoRegistro are considered active by default.
 */
export function isActiveRecord(item?: { estadoRegistro?: EstadoRegistro } | null): boolean {
  return item?.estadoRegistro !== 'Anulado';
}

export function getUserDisplayName(email?: string): string {
  if (!email) return 'yanosky';
  const clean = email.trim().toLowerCase();
  const map: Record<string, string> = {
    'acostacastilleroyanosky@gmail.com': 'yanosky',
    'lauramarthaqt98@gmail.com': 'laura',
    'cakesjoselaura@gmail.com': 'tatao',
    'dulceriatatao@gmail.com': 'soporte',
  };
  if (map[clean]) return map[clean];
  const atIdx = clean.indexOf('@');
  return atIdx > 0 ? clean.substring(0, atIdx) : clean;
}

export function formatAuditTimestamp(isoString?: string, fallbackDate?: string): string {
  if (isoString) {
    try {
      const d = new Date(isoString);
      if (!isNaN(d.getTime())) {
        const datePart = d.toLocaleDateString('es-CU', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const timePart = d.toLocaleTimeString('es-CU', { hour: '2-digit', minute: '2-digit' });
        return `${datePart} ${timePart}`;
      }
    } catch {}
  }
  if (fallbackDate) {
    return `${fallbackDate} 00:00`;
  }
  return '—';
}

/**
 * Formats a numeric amount according to locale es-CU with thousands separator and two decimal places.
 * NEVER shows currency symbols or letters (no CUP, no $, no USD, no EUR).
 * Example: 3233190 -> 3,233,190.00
 */
export function formatNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || isNaN(val)) {
    return '0.00';
  }
  return new Intl.NumberFormat('es-CU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val);
}

/**
 * Formats an ISO date string (YYYY-MM-DD or full ISO) as dd/mm/aaaa.
 */
export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  const clean = dateStr.slice(0, 10);
  const parts = clean.split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day}/${month}/${year}`;
  }
  return dateStr;
}

/**
 * Obtains the price of a product on a specific date based on its price history.
 * If range has desde <= fecha and (hasta === null or hasta >= fecha).
 */
export function getPrecioVigente(producto: Producto, fecha: string): number {
  if (!producto.historicoPrecios || producto.historicoPrecios.length === 0) {
    return producto.precioVigente || 0;
  }
  const match = producto.historicoPrecios.find((h) => {
    const matchesDesde = h.desde <= fecha;
    const matchesHasta = h.hasta === null || h.hasta >= fecha;
    return matchesDesde && matchesHasta;
  });
  if (match) {
    return match.precio;
  }
  return producto.precioVigente || 0;
}

/**
 * Obtains the unit profit for a product on a specific date.
 * Masas = 0.
 * Otherwise takes the latest valid entry with desde <= fecha.
 */
export function getGananciaUnidad(productoNombre: string, fecha: string, meta: MetaConfig): number {
  if (productoNombre === 'Masas') return 0;
  if (!meta.gananciaPorUnidad) return 0;

  const validEntries = meta.gananciaPorUnidad
    .filter((g) => g.producto.toLowerCase() === productoNombre.toLowerCase() && g.desde <= fecha)
    .sort((a, b) => b.desde.localeCompare(a.desde));

  if (validEntries.length > 0) {
    return validEntries[0].valor;
  }
  return 0;
}

/**
 * Worker payment per sweet for a given product.
 */
export function getPagoPorDulce(productoNombre: string, meta: MetaConfig): number {
  if (!meta.pagoPorDulceTrabajador) return 0;
  return meta.pagoPorDulceTrabajador[productoNombre] || 0;
}

/**
 * Weekly profit sharing calculation according to the rules:
 * De la ganancia semanal se descuenta el Fondo del negocio (fondoPct, 30%);
 * Del resto se descuenta el Administrador (administradorPct, 20%);
 * Lo que queda se divide a partes iguales entre los dueños (Tatao y Carlos).
 */
export function calculateReparto(
  ganancia: number,
  fondoPct = 0.3,
  adminPct = 0.2,
  numDuenos = 2
) {
  const fondo = ganancia * fondoPct;
  const queda = ganancia - fondo;
  const administrador = queda * adminPct;
  const paraDuenos = queda - administrador;
  const cadaDueno = numDuenos > 0 ? paraDuenos / numDuenos : 0;

  return {
    ganancia,
    fondo,
    queda,
    administrador,
    paraDuenos,
    cadaDueno,
  };
}

export interface ProductSummary {
  producto: string;
  producido: number;
  vendido: number;
  ingresos: number;
  salarios: number;
  materiales: number;
  ganancia: number;
  margen: number; // ganancia / ingresos
  diferencia: number; // producido - vendido
}

/**
 * Calculates the product summary for the Dashboard across filtered sales and production.
 */
export function calculateProductSummary(
  ventasFiltradas: VentaVale[],
  produccionFiltrada: ProduccionLote[],
  meta: MetaConfig,
  productosList: Producto[]
): { items: ProductSummary[]; total: ProductSummary } {
  const activeVentas = ventasFiltradas.filter(isActiveRecord);
  const activeProduccion = produccionFiltrada.filter(isActiveRecord);

  // Aggregate sales by product
  const salesByProduct: Record<string, { vendido: number; ingresos: number; ganancia: number }> = {};
  activeVentas.forEach((v) => {
    v.lineas.forEach((line) => {
      const p = line.producto;
      if (!salesByProduct[p]) {
        salesByProduct[p] = { vendido: 0, ingresos: 0, ganancia: 0 };
      }
      salesByProduct[p].vendido += line.cantidad;
      salesByProduct[p].ingresos += line.importe;
      const gananciaUnit = getGananciaUnidad(p, v.fecha, meta);
      salesByProduct[p].ganancia += line.cantidad * gananciaUnit;
    });
  });

  // Aggregate production by product
  const prodByProduct: Record<string, { producido: number; salarios: number }> = {};
  activeProduccion.forEach((p) => {
    const prodName = p.producto;
    if (!prodByProduct[prodName]) {
      prodByProduct[prodName] = { producido: 0, salarios: 0 };
    }
    prodByProduct[prodName].producido += p.cantidad;
    const pago = getPagoPorDulce(prodName, meta);
    prodByProduct[prodName].salarios += p.cantidad * pago;
  });

  const allNames = Array.from(
    new Set([
      ...productosList.map((p) => p.nombre),
      ...Object.keys(salesByProduct),
      ...Object.keys(prodByProduct),
    ])
  ).sort();

  const items: ProductSummary[] = allNames
    .map((nombre) => {
      const s = salesByProduct[nombre] || { vendido: 0, ingresos: 0, ganancia: 0 };
      const pr = prodByProduct[nombre] || { producido: 0, salarios: 0 };

      // Materiales (costo implícito) = Ingresos − Salarios − Ganancia
      // Exclusivo para Masas: fijar en 0 por ahora hasta implementar menú de Recetas
      let materiales = s.ingresos - pr.salarios - s.ganancia;
      if (nombre === 'Masas') {
        materiales = 0;
      }
      const margen = s.ingresos > 0 ? s.ganancia / s.ingresos : 0;
      const diferencia = pr.producido - s.vendido;

      return {
        producto: nombre,
        producido: pr.producido,
        vendido: s.vendido,
        ingresos: s.ingresos,
        salarios: pr.salarios,
        materiales,
        ganancia: s.ganancia,
        margen,
        diferencia,
      };
    })
    .filter((item) => item.producido > 0 || item.vendido > 0);

  const totalProducido = items.reduce((acc, i) => acc + i.producido, 0);
  const totalVendido = items.reduce((acc, i) => acc + i.vendido, 0);
  const totalIngresos = items.reduce((acc, i) => acc + i.ingresos, 0);
  const totalSalarios = items.reduce((acc, i) => acc + i.salarios, 0);
  const totalGanancia = items.reduce((acc, i) => acc + i.ganancia, 0);
  const totalMateriales = items.reduce((acc, i) => acc + i.materiales, 0);
  const totalMargen = totalIngresos > 0 ? totalGanancia / totalIngresos : 0;
  const totalDiferencia = totalProducido - totalVendido;

  const total: ProductSummary = {
    producto: 'TOTAL',
    producido: totalProducido,
    vendido: totalVendido,
    ingresos: totalIngresos,
    salarios: totalSalarios,
    materiales: totalMateriales,
    ganancia: totalGanancia,
    margen: totalMargen,
    diferencia: totalDiferencia,
  };

  return { items, total };
}

export interface DailyOperationDetail {
  fecha: string;
  diaNombre: string;
  unidProducidas: number;
  unidVendidas: number;
  ingresos: number;
  salarios: number;
  materiales: number;
  ganancia: number;
  margen: number;
  gananciaAcumulada: number;
}

const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/**
 * Calculates the Daily Operation Detail table for Dashboard.
 */
export function calculateDailyOperations(
  ventasFiltradas: VentaVale[],
  produccionFiltrada: ProduccionLote[],
  meta: MetaConfig
): DailyOperationDetail[] {
  const activeVentas = ventasFiltradas.filter(isActiveRecord);
  const activeProduccion = produccionFiltrada.filter(isActiveRecord);

  const datesSet = new Set<string>();
  activeVentas.forEach((v) => datesSet.add(v.fecha));
  activeProduccion.forEach((p) => datesSet.add(p.fecha));

  const sortedDates = Array.from(datesSet).sort();

  let acumulada = 0;
  const result: DailyOperationDetail[] = [];

  sortedDates.forEach((fecha) => {
    const dateObj = new Date(fecha + 'T12:00:00');
    const diaNombre = DIAS_SEMANA[dateObj.getDay()];

    const vDia = activeVentas.filter((v) => v.fecha === fecha);
    const pDia = activeProduccion.filter((p) => p.fecha === fecha);

    // Units produced excluding Masas (per prompt rule: Masas no cuenta como unidad)
    const unidProducidas = pDia
      .filter((p) => p.producto !== 'Masas')
      .reduce((s, p) => s + p.cantidad, 0);

    let unidVendidas = 0;
    let ingresos = 0;
    let ganancia = 0;

    vDia.forEach((v) => {
      v.lineas.forEach((l) => {
        unidVendidas += l.cantidad;
        ingresos += l.importe;
        const gUnit = getGananciaUnidad(l.producto, fecha, meta);
        ganancia += l.cantidad * gUnit;
      });
    });

    // Salarios produced on this day
    const salarios = pDia.reduce((s, p) => {
      const pago = getPagoPorDulce(p.producto, meta);
      return s + p.cantidad * pago;
    }, 0);

    const materiales = ingresos - salarios - ganancia;
    const margen = ingresos > 0 ? ganancia / ingresos : 0;
    acumulada += ganancia;

    result.push({
      fecha,
      diaNombre,
      unidProducidas,
      unidVendidas,
      ingresos,
      salarios,
      materiales,
      ganancia,
      margen,
      gananciaAcumulada: acumulada,
    });
  });

  return result;
}

/**
 * Alerta de Conciliación (Producción vs Ventas):
 * ALWAYS analyzes the whole historical record.
 * Excludes product "Masas".
 */
export interface ReconciliationMismatchDay {
  fecha: string;
  producido: number;
  vendido: number;
  diferencia: number;
  justificado?: boolean;
  notaJustificacion?: string;
  justificacionId?: string;
}

export interface ReconciliationCandy {
  producto: string;
  producidoTotal: number;
  vendidoTotal: number;
  diferenciaTotal: number;
  diasConDiferencia: ReconciliationMismatchDay[];
  diasPendientes: ReconciliationMismatchDay[];
  diasJustificados: ReconciliationMismatchDay[];
}

export function calculateReconciliation(
  allProduccion: ProduccionLote[],
  allVentas: VentaVale[],
  justificaciones: JustificacionDiferencia[] = []
): {
  cuadrada: boolean;
  cuadradaOJustificada: boolean;
  totalPendientes: number;
  totalJustificados: number;
  netGlobal: number;
  desglosePorDulce: ReconciliationCandy[];
} {
  // Exclude Masas and annulled records
  const prodSinMasas = allProduccion.filter((p) => isActiveRecord(p) && p.producto !== 'Masas');
  const salesSinMasas: { fecha: string; producto: string; cantidad: number }[] = [];
  allVentas.filter(isActiveRecord).forEach((v) => {
    v.lineas.forEach((l) => {
      if (l.producto !== 'Masas') {
        salesSinMasas.push({ fecha: v.fecha, producto: l.producto, cantidad: l.cantidad });
      }
    });
  });

  // Group by (producto, fecha)
  const productDates = new Map<string, { producido: number; vendido: number }>();
  const allProducts = new Set<string>();

  prodSinMasas.forEach((p) => {
    allProducts.add(p.producto);
    const key = `${p.producto}___${p.fecha}`;
    const curr = productDates.get(key) || { producido: 0, vendido: 0 };
    curr.producido += p.cantidad;
    productDates.set(key, curr);
  });

  salesSinMasas.forEach((s) => {
    allProducts.add(s.producto);
    const key = `${s.producto}___${s.fecha}`;
    const curr = productDates.get(key) || { producido: 0, vendido: 0 };
    curr.vendido += s.cantidad;
    productDates.set(key, curr);
  });

  const desglosePorDulce: ReconciliationCandy[] = [];
  let totalProducido = 0;
  let totalVendido = 0;
  let totalPendientesCount = 0;
  let totalJustificadosCount = 0;

  allProducts.forEach((prod) => {
    let pTot = 0;
    let vTot = 0;
    const diasConDiferencia: ReconciliationMismatchDay[] = [];

    // Find all dates for this product
    const prodKeys = Array.from(productDates.keys())
      .filter((k) => k.startsWith(`${prod}___`))
      .sort();

    prodKeys.forEach((key) => {
      const fecha = key.split('___')[1];
      const data = productDates.get(key)!;
      pTot += data.producido;
      vTot += data.vendido;
      const diff = data.producido - data.vendido;
      if (diff !== 0) {
        // Check if there is a justification for this date/product
        const justif = justificaciones.find((j) => {
          const matchFecha =
            j.fecha === fecha ||
            (j.fecha === '2026-09-29' && fecha === '2026-09-29') ||
            (j.fecha === '2026-10-15' && fecha === '2026-10-15');
          const matchProd = !j.producto || j.producto === prod || j.producto === 'Todos' || j.producto === 'General';
          return matchFecha && matchProd;
        });

        const isJustified = !!justif;
        if (isJustified) {
          totalJustificadosCount++;
        } else {
          totalPendientesCount++;
        }

        diasConDiferencia.push({
          fecha,
          producido: data.producido,
          vendido: data.vendido,
          diferencia: diff,
          justificado: isJustified,
          notaJustificacion: justif?.nota,
          justificacionId: justif?.id,
        });
      }
    });

    const diffTot = pTot - vTot;
    totalProducido += pTot;
    totalVendido += vTot;

    if (diffTot !== 0 || diasConDiferencia.length > 0) {
      const diasPendientes = diasConDiferencia.filter((d) => !d.justificado);
      const diasJustificados = diasConDiferencia.filter((d) => d.justificado);

      desglosePorDulce.push({
        producto: prod,
        producidoTotal: pTot,
        vendidoTotal: vTot,
        diferenciaTotal: diffTot,
        diasConDiferencia,
        diasPendientes,
        diasJustificados,
      });
    }
  });

  const netGlobal = totalProducido - totalVendido;
  const cuadrada = netGlobal === 0 && desglosePorDulce.length === 0;
  const cuadradaOJustificada = cuadrada || totalPendientesCount === 0;

  return {
    cuadrada,
    cuadradaOJustificada,
    totalPendientes: totalPendientesCount,
    totalJustificados: totalJustificadosCount,
    netGlobal,
    desglosePorDulce,
  };
}

/**
 * Calculates daily cash table from fechaInicio to today (or last transaction date).
 */
export interface DailyCashRow {
  fecha: string;
  saldoInicial: number;
  ventas: number;
  salarioTrabajadores: number;
  salarioAdministrador: number;
  salarioTatao: number;
  salarioCarlos: number;
  materiasPrimas: number;
  materiales: number;
  limpieza: number;
  electricidad: number;
  totalGastos: number;
  saldoFinal: number;
}

export function calculateDailyCashHistory(
  cajaConfig: CajaConfig,
  ventas: VentaVale[],
  gastos: GastoItem[],
  endDateStr: string
): { rows: DailyCashRow[]; totales: Omit<DailyCashRow, 'fecha' | 'saldoInicial' | 'saldoFinal'> } {
  const startDateStr = cajaConfig.fechaInicio;

  // Generate date array from startDateStr to max(endDateStr, today)
  const dCur = new Date(startDateStr + 'T12:00:00');
  const dEnd = new Date(endDateStr + 'T12:00:00');

  const rows: DailyCashRow[] = [];
  let currentSaldo = cajaConfig.saldoInicial;

  let totVentas = 0;
  let totSalTrab = 0;
  let totSalAdm = 0;
  let totSalTat = 0;
  let totSalCar = 0;
  let totMP = 0;
  let totMat = 0;
  let totLimp = 0;
  let totElec = 0;
  let totGastos = 0;

  const activeVentas = ventas.filter(isActiveRecord);
  const activeGastos = gastos.filter(isActiveRecord);

  while (dCur <= dEnd) {
    const yyyy = dCur.getFullYear();
    const mm = String(dCur.getMonth() + 1).padStart(2, '0');
    const dd = String(dCur.getDate()).padStart(2, '0');
    const fStr = `${yyyy}-${mm}-${dd}`;

    // Ventas on this day
    const ventasDia = activeVentas
      .filter((v) => v.fecha === fStr)
      .reduce((s, v) => s + v.importeTotal, 0);

    // Only active expenses paid in Efectivo
    const gastosEfectivo = activeGastos.filter(
      (g) => g.fecha === fStr && (g.formaPago === 'Efectivo' || !g.formaPago)
    );

    let salTrab = 0;
    let salAdm = 0;
    let salTat = 0;
    let salCar = 0;
    let mp = 0;
    let mat = 0;
    let limp = 0;
    let elec = 0;

    gastosEfectivo.forEach((g) => {
      if (g.categoria === 'Salarios') {
        const cLower = g.concepto.toLowerCase();
        if (cLower.includes('administrador')) {
          salAdm += g.importe;
        } else if (cLower.includes('tatao')) {
          salTat += g.importe;
        } else if (cLower.includes('carlos')) {
          salCar += g.importe;
        } else {
          salTrab += g.importe;
        }
      } else if (g.categoria === 'Materias Primas') {
        mp += g.importe;
      } else if (g.categoria === 'Materiales') {
        mat += g.importe;
      } else if (g.categoria === 'Limpieza') {
        limp += g.importe;
      } else if (g.categoria === 'Electricidad') {
        elec += g.importe;
      }
    });

    const dayTotalGastos = salTrab + salAdm + salTat + salCar + mp + mat + limp + elec;
    const daySaldoInicial = currentSaldo;
    const daySaldoFinal = daySaldoInicial + ventasDia - dayTotalGastos;
    currentSaldo = daySaldoFinal;

    totVentas += ventasDia;
    totSalTrab += salTrab;
    totSalAdm += salAdm;
    totSalTat += salTat;
    totSalCar += salCar;
    totMP += mp;
    totMat += mat;
    totLimp += limp;
    totElec += elec;
    totGastos += dayTotalGastos;

    rows.push({
      fecha: fStr,
      saldoInicial: daySaldoInicial,
      ventas: ventasDia,
      salarioTrabajadores: salTrab,
      salarioAdministrador: salAdm,
      salarioTatao: salTat,
      salarioCarlos: salCar,
      materiasPrimas: mp,
      materiales: mat,
      limpieza: limp,
      electricidad: elec,
      totalGastos: dayTotalGastos,
      saldoFinal: daySaldoFinal,
    });

    dCur.setDate(dCur.getDate() + 1);
  }

  return {
    rows,
    totales: {
      ventas: totVentas,
      salarioTrabajadores: totSalTrab,
      salarioAdministrador: totSalAdm,
      salarioTatao: totSalTat,
      salarioCarlos: totSalCar,
      materiasPrimas: totMP,
      materiales: totMat,
      limpieza: totLimp,
      electricidad: totElec,
      totalGastos: totGastos,
    },
  };
}

export interface WeeklyCashDayExpense {
  fecha: string;
  materiales: number;
  limpieza: number;
  electricidad: number;
  otros: number;
  total: number;
  conceptos: string[];
}

export interface WeeklyCashRow {
  fecha: string; // Sábado de cierre (YYYY-MM-DD)
  semanaDesde: string; // Inicio efectivo (YYYY-MM-DD)
  semanaHasta: string; // Sábado de cierre (YYYY-MM-DD)
  saldoInicial: number;
  gananciaSemana: number;
  fondoPct: number;
  aporteFondo: number;
  gastos: number; // Materiales + Limpieza + Electricidad + Otros (Efectivo y Transferencia)
  desgloseGastos: {
    materiales: number;
    limpieza: number;
    electricidad: number;
    otros: number;
  };
  gastosPorDia: WeeklyCashDayExpense[];
  saldoFinal: number;
  repartoEstado: 'Pagado' | 'Pendiente' | 'Sin reparto';
}

function formatDateISO(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function addDaysISO(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return formatDateISO(d);
}

/**
 * Calculates total inventory value in Almacén using the same presentation-factor logic as WarehouseView.
 */
export function calculateWarehouseTotalValue(almacen: AlmacenItem[] = []): number {
  return (almacen || []).reduce((sum, item) => {
    const existencia = Number(item.existencia) || 0;
    const precio = Number(item.precio) || 0;
    let factor = 1;
    if (item.contenidoTotal && item.contenidoTotal > 0) {
      factor = item.contenidoTotal;
    } else if (item.presentacion) {
      const matches = [
        ...item.presentacion
          .trim()
          .matchAll(/(\d+(?:[.,]\d+)?)\s*([a-zA-ZáéíóúÁÉÍÓÚñÑüÜ]+)?/g),
      ];
      const withUnit = [...matches].reverse().find((m) => m[2] && m[2].trim().length > 0);
      if (withUnit) {
        const parsed = parseFloat(withUnit[1].replace(',', '.'));
        if (!isNaN(parsed) && parsed > 0) {
          factor = parsed;
        }
      }
    }
    return sum + (existencia / factor) * precio;
  }, 0);
}

/**
 * Calculates weekly cash fund audit closing each Saturday:
 * - Week runs Sunday -> Saturday.
 * - Each Saturday adds fondoPct (e.g. 30%) of that closed week's profit (always, whether paid or pending).
 * - Subtracts active expenses of categories Materiales, Limpieza, Electricidad, and Otros regardless of payment method.
 */
export function calculateWeeklyFundCashHistory(
  cajaConfig: CajaConfig,
  ventas: VentaVale[],
  gastos: GastoItem[],
  repartos: RepartoSemanal[],
  meta: MetaConfig,
  endDateStr: string
): {
  rows: WeeklyCashRow[];
  totales: {
    gananciaSemana: number;
    aporteFondo: number;
    gastos: number;
    materiales: number;
    limpieza: number;
    electricidad: number;
    otros: number;
  };
  saldoActual: number;
} {
  const startDateStr = cajaConfig?.fechaInicio || '2026-09-21';
  const initialSaldo = Number(cajaConfig?.saldoInicial) || 0;
  const fondoPct = meta?.reparto?.fondoPct ?? 0.3;

  if (!endDateStr || startDateStr > endDateStr) {
    return {
      rows: [],
      totales: {
        gananciaSemana: 0,
        aporteFondo: 0,
        gastos: 0,
        materiales: 0,
        limpieza: 0,
        electricidad: 0,
        otros: 0,
      },
      saldoActual: initialSaldo,
    };
  }

  const activeVentas = (ventas || []).filter(isActiveRecord);
  const activeGastos = (gastos || []).filter(isActiveRecord);
  const activeRepartos = (repartos || []).filter(isActiveRecord);

  const dStart = new Date(startDateStr + 'T12:00:00');
  let weekStartStr = addDaysISO(startDateStr, -dStart.getDay()); // Sunday of the week containing fechaInicio
  let currentSaldo = initialSaldo;

  const rows: WeeklyCashRow[] = [];
  let totGanancia = 0;
  let totAporte = 0;
  let totGastos = 0;
  let totMat = 0;
  let totLimp = 0;
  let totElec = 0;
  let totOtros = 0;

  while (true) {
    const weekEndStr = addDaysISO(weekStartStr, 6); // Saturday (close of Sunday -> Saturday week)
    if (weekEndStr > endDateStr) break;

    const effectiveStart = startDateStr > weekStartStr ? startDateStr : weekStartStr;

    const matchedReparto = activeRepartos.find(
      (r) => r.desde === weekStartStr && r.hasta === weekEndStr
    );
    const hasSalesBeforeEffectiveStart =
      effectiveStart > weekStartStr &&
      activeVentas.some((v) => v.fecha >= weekStartStr && v.fecha < effectiveStart);

    let gananciaSemana = 0;
    if (matchedReparto && matchedReparto.estado === 'Pagado' && !hasSalesBeforeEffectiveStart) {
      gananciaSemana = matchedReparto.ganancia;
    } else {
      activeVentas
        .filter((v) => v.fecha >= effectiveStart && v.fecha <= weekEndStr)
        .forEach((v) => {
          v.lineas.forEach((l) => {
            gananciaSemana += l.cantidad * getGananciaUnidad(l.producto, v.fecha, meta);
          });
        });
    }

    const aporteFondo = gananciaSemana * fondoPct;

    let mat = 0;
    let limp = 0;
    let elec = 0;
    let otros = 0;
    const dayMap = new Map<string, WeeklyCashDayExpense>();

    activeGastos
      .filter((g) => g.fecha >= effectiveStart && g.fecha <= weekEndStr)
      .forEach((g) => {
        if (
          g.categoria !== 'Materiales' &&
          g.categoria !== 'Limpieza' &&
          g.categoria !== 'Electricidad' &&
          g.categoria !== 'Otros'
        ) {
          return;
        }

        const entry = dayMap.get(g.fecha) || {
          fecha: g.fecha,
          materiales: 0,
          limpieza: 0,
          electricidad: 0,
          otros: 0,
          total: 0,
          conceptos: [],
        };

        if (g.categoria === 'Materiales') {
          mat += g.importe;
          entry.materiales += g.importe;
        } else if (g.categoria === 'Limpieza') {
          limp += g.importe;
          entry.limpieza += g.importe;
        } else if (g.categoria === 'Electricidad') {
          elec += g.importe;
          entry.electricidad += g.importe;
        } else if (g.categoria === 'Otros') {
          otros += g.importe;
          entry.otros += g.importe;
        }

        entry.total += g.importe;
        if (g.concepto && g.concepto.trim()) {
          entry.conceptos.push(g.concepto.trim());
        }
        dayMap.set(g.fecha, entry);
      });

    const gastosPorDia = Array.from(dayMap.values())
      .filter((d) => d.total > 0)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));

    const gastosSemana = mat + limp + elec + otros;
    const saldoInicial = currentSaldo;
    const saldoFinal = saldoInicial + aporteFondo - gastosSemana;
    currentSaldo = saldoFinal;

    totGanancia += gananciaSemana;
    totAporte += aporteFondo;
    totGastos += gastosSemana;
    totMat += mat;
    totLimp += limp;
    totElec += elec;
    totOtros += otros;

    rows.push({
      fecha: weekEndStr,
      semanaDesde: effectiveStart,
      semanaHasta: weekEndStr,
      saldoInicial,
      gananciaSemana,
      fondoPct,
      aporteFondo,
      gastos: gastosSemana,
      desgloseGastos: {
        materiales: mat,
        limpieza: limp,
        electricidad: elec,
        otros,
      },
      gastosPorDia,
      saldoFinal,
      repartoEstado: matchedReparto ? matchedReparto.estado : 'Sin reparto',
    });

    weekStartStr = addDaysISO(weekStartStr, 7);
  }

  return {
    rows,
    totales: {
      gananciaSemana: totGanancia,
      aporteFondo: totAporte,
      gastos: totGastos,
      materiales: totMat,
      limpieza: totLimp,
      electricidad: totElec,
      otros: totOtros,
    },
    saldoActual: currentSaldo,
  };
}

export interface RecetaAgotadoItem {
  ingredienteId: string;
  materialId: string;
  materialNombre: string;
  motivo: 'agotado' | 'eliminado' | 'subreceta';
}

/**
 * Checks whether a recipe references any warehouse material that is out of stock (existencia <= 0)
 * or missing from warehouse, including nested sub-recipes.
 */
export function getRecetaAgotados(
  receta: Receta,
  almacen: AlmacenItem[],
  allRecetas: Receta[] = [],
  visited: Set<string> = new Set()
): RecetaAgotadoItem[] {
  if (visited.has(receta.id)) return [];
  const nextVisited = new Set(visited);
  nextVisited.add(receta.id);

  const agotados: RecetaAgotadoItem[] = [];

  (receta.ingredientes || []).forEach((ing) => {
    if (ing.tipo === 'receta') {
      const subRec = allRecetas.find((r) => r.id === ing.materialId);
      if (!subRec) {
        agotados.push({
          ingredienteId: ing.id,
          materialId: ing.materialId,
          materialNombre: ing.materialNombre,
          motivo: 'eliminado',
        });
      } else if (getRecetaAgotados(subRec, almacen, allRecetas, nextVisited).length > 0) {
        agotados.push({
          ingredienteId: ing.id,
          materialId: ing.materialId,
          materialNombre: ing.materialNombre,
          motivo: 'subreceta',
        });
      }
      return;
    }

    const mat = almacen.find((m) => m.id === ing.materialId);
    if (!mat) {
      agotados.push({
        ingredienteId: ing.id,
        materialId: ing.materialId,
        materialNombre: ing.materialNombre,
        motivo: 'eliminado',
      });
    } else if ((Number(mat.existencia) || 0) <= 0) {
      const label =
        mat.marca && !ing.materialNombre.includes(mat.marca)
          ? `${mat.producto} — ${mat.marca}`
          : ing.materialNombre;
      agotados.push({
        ingredienteId: ing.id,
        materialId: ing.materialId,
        materialNombre: label,
        motivo: 'agotado',
      });
    }
  });

  return agotados;
}

/**
 * Calculates the proportional cost of an ingredient portion with unit conversion
 * (kg <-> g <-> lb using Cuban 0.46 kg standard, L <-> ml).
 */
export function calculatePortionCost(
  materialPrice: number,
  materialPackageSize: number,
  materialUnit: string,
  portionQuantity: number,
  portionUnit: string
): number {
  if (materialPackageSize <= 0 || materialPrice <= 0 || portionQuantity <= 0) return 0;

  const matUnit = (materialUnit || '').trim().toLowerCase();
  const porUnit = (portionUnit || '').trim().toLowerCase();

  if (matUnit === porUnit) {
    return (portionQuantity / materialPackageSize) * materialPrice;
  }

  // Weight conversions: kg <-> g <-> lb
  if (matUnit === 'kg' && porUnit === 'g') {
    const portionInKg = portionQuantity / 1000;
    return (portionInKg / materialPackageSize) * materialPrice;
  }
  if (matUnit === 'g' && porUnit === 'kg') {
    const portionInG = portionQuantity * 1000;
    return (portionInG / materialPackageSize) * materialPrice;
  }
  if (matUnit === 'kg' && (porUnit === 'lb' || porUnit === 'lbs' || porUnit === 'libras' || porUnit === 'libra')) {
    const portionInKg = portionQuantity * 0.46; // Cuban pound standard
    return (portionInKg / materialPackageSize) * materialPrice;
  }
  if ((matUnit === 'lb' || matUnit === 'lbs' || matUnit === 'libras' || matUnit === 'libra') && porUnit === 'g') {
    const portionInLb = portionQuantity / 460;
    return (portionInLb / materialPackageSize) * materialPrice;
  }
  if ((matUnit === 'lb' || matUnit === 'lbs' || matUnit === 'libras' || matUnit === 'libra') && porUnit === 'kg') {
    const portionInLb = portionQuantity / 0.46;
    return (portionInLb / materialPackageSize) * materialPrice;
  }

  // Volume conversions: L <-> ml
  if (
    (matUnit === 'l' || matUnit === 'litro' || matUnit === 'litros') &&
    (porUnit === 'ml' || porUnit === 'mililitros')
  ) {
    const portionInL = portionQuantity / 1000;
    return (portionInL / materialPackageSize) * materialPrice;
  }
  if (matUnit === 'ml' && (porUnit === 'l' || porUnit === 'litro' || porUnit === 'litros')) {
    const portionInMl = portionQuantity * 1000;
    return (portionInMl / materialPackageSize) * materialPrice;
  }

  return (portionQuantity / materialPackageSize) * materialPrice;
}

