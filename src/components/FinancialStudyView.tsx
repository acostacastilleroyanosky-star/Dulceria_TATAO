import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { calculateReparto, formatDate, formatNumber } from '../lib/calculations';
import {
  computeFinancialStudy,
  CostingStatus,
  ProductCostProfile,
} from '../lib/financialAnalysis';
import { QuickDatePreset, toISODate } from '../utils/dateUtils';
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  Calculator,
  CheckCircle2,
  FlaskConical,
  Info,
  Landmark,
  LayoutDashboard,
  RotateCcw,
  Scale,
} from 'lucide-react';

type StudySubTab = 'principal' | 'comparativa' | 'costeo' | 'diario_caja' | 'repartos' | 'contabilidad';

function statusBadgeClass(status: CostingStatus): string {
  switch (status) {
    case 'Real':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    case 'Estimado':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'Incompleto':
      return 'bg-rose-100 text-rose-800 border-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

function formatOptionalNumber(val: number | null | undefined, pendingLabel = 'Incompleto'): string {
  if (val === null || val === undefined || isNaN(val)) return pendingLabel;
  return formatNumber(val);
}

function formatDelta(val: number | null | undefined): string {
  if (val === null || val === undefined || isNaN(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${formatNumber(val)}`;
}

export const FinancialStudyView: React.FC = () => {
  const { data, fechaDesde, fechaHasta, setDateRange, applyQuickPreset } = useApp();

  const [activeTab, setActiveTab] = useState<StudySubTab>('principal');
  const [clienteFiltro, setClienteFiltro] = useState<string>('Todos');
  const [productoFiltro, setProductoFiltro] = useState<string>('Todos');
  const [incluirAdicionalReceta, setIncluirAdicionalReceta] = useState<boolean>(false);
  const [manualOverrides, setManualOverrides] = useState<Record<string, string>>({});
  const [selectedProfile, setSelectedProfile] = useState<ProductCostProfile | null>(null);

  const parsedOverrides = useMemo(() => {
    const map: Record<string, number> = {};
    Object.entries(manualOverrides).forEach(([prod, strVal]) => {
      const n = parseFloat(strVal);
      if (!isNaN(n) && n > 0) map[prod] = n;
    });
    return map;
  }, [manualOverrides]);

  const sortedClientes = useMemo(
    () => [...data.clientes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })),
    [data.clientes]
  );

  const study = useMemo(
    () =>
      computeFinancialStudy(data, {
        fechaDesde,
        fechaHasta,
        clienteFiltro,
        productoFiltro,
        incluirAdicionalRecetaEnCosto: incluirAdicionalReceta,
        fechaCorteCaja: toISODate(new Date()),
        manualCostOverrides: parsedOverrides,
      }),
    [data, fechaDesde, fechaHasta, clienteFiltro, productoFiltro, incluirAdicionalReceta, parsedOverrides]
  );

  const { summary, panelEstudio, productRows, profiles, dailyRows, cashComparison, twoAccountReconciliation, repartoRows, findings, conceptualAccounting } = study;
  const quickButtons: QuickDatePreset[] = ['Hoy', 'Semana', 'Todo'];

  const repartoOficialRef = useMemo(() => {
    const fondoPct = data.meta.reparto?.fondoPct ?? 0.3;
    const adminPct = data.meta.reparto?.administradorPct ?? 0.2;
    const numDuenos = (data.meta.reparto?.duenos ?? ['Tatao', 'Carlos']).length;
    return calculateReparto(summary.gananciaOficialPrevista, fondoPct, adminPct, numDuenos);
  }, [summary.gananciaOficialPrevista, data.meta.reparto]);

  const hasOverrides = Object.keys(parsedOverrides).length > 0;

  return (
    <div className="space-y-4 pb-10">
      {/* Banner Informativo: Modo Estudio Independiente */}
      <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 shadow-2xs flex flex-wrap items-start justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-900 shrink-0">
            <FlaskConical className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <div className="font-bold text-amber-950 text-xs sm:text-sm">
              Estudio y Comparativa Contable (Solo Consulta)
            </div>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              Los cálculos oficiales del dueño en <strong>Panel, Producción, Caja y Precios</strong> se mantienen intactos. Este módulo calcula aparte los costos reales desde <strong>Recetas y Almacén</strong>, separa ingresos, mano de obra e indirectos, y muestra la diferencia exacta frente al cálculo oficial.
            </p>
          </div>
        </div>
        {hasOverrides && (
          <button
            type="button"
            onClick={() => setManualOverrides({})}
            className="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded flex items-center gap-1 shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Limpiar simulaciones</span>
          </button>
        )}
      </div>

      {/* Barra de Filtros + Opciones de Estudio */}
      <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-2xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Desde:</label>
              <input
                type="date"
                value={fechaDesde}
                onChange={(e) => setDateRange(e.target.value, fechaHasta)}
                className="w-36 h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Hasta:</label>
              <input
                type="date"
                value={fechaHasta}
                onChange={(e) => setDateRange(fechaDesde, e.target.value)}
                className="w-36 h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center gap-1">
              {quickButtons.map((btn) => (
                <button
                  key={btn}
                  type="button"
                  onClick={() => applyQuickPreset(btn)}
                  className="px-2 py-1 text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded transition-colors"
                >
                  {btn}
                </button>
              ))}
              <button
                type="button"
                onClick={() => applyQuickPreset('Restablecer')}
                className="px-2 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded border border-amber-200 transition-colors"
              >
                Restablecer
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Cliente:</label>
              <select
                value={clienteFiltro}
                onChange={(e) => setClienteFiltro(e.target.value)}
                className="h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              >
                <option value="Todos">Todos</option>
                {sortedClientes.map((c) => (
                  <option key={c.id} value={c.nombre}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Producto:</label>
              <select
                value={productoFiltro}
                onChange={(e) => setProductoFiltro(e.target.value)}
                className="h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              >
                <option value="Todos">Todos</option>
                {data.productos.map((p) => (
                  <option key={p.id} value={p.nombre}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Sub-navegación + Toggle % adicional receta */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'principal', label: 'Resumen y Reparto', icon: LayoutDashboard },
                { id: 'comparativa', label: 'Comparativa General', icon: Scale },
                { id: 'costeo', label: 'Costeo por Recetas', icon: BookOpen },
                { id: 'diario_caja', label: 'Detalle Diario y Caja', icon: Landmark },
                { id: 'repartos', label: `Repartos y Hallazgos (${findings.length})`, icon: Calculator },
                { id: 'contabilidad', label: 'Preparación Contable (Conceptual)', icon: BookMarked },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <label className="flex items-center gap-1.5 text-[11px] text-gray-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirAdicionalReceta}
              onChange={(e) => setIncluirAdicionalReceta(e.target.checked)}
              className="rounded border-gray-300 text-amber-600 focus:ring-amber-500"
            />
            <span>Incluir % adicional de receta en costo unitario</span>
          </label>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB PRINCIPAL: RESUMEN POR PRODUCTO Y REPARTO (FÓRMULAS DE RECETAS)   */}
      {/* ===================================================================== */}
      {activeTab === 'principal' && (
        <div className="space-y-4">
          {/* Cinta metodológica */}
          <div className="bg-white border border-gray-200 rounded-lg px-3 py-2 shadow-2xs text-[11px] text-gray-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Fórmulas de Estudio:</strong>{' '}
              <span className="text-gray-800">Materiales = Unid. producidas × Costo unitario de receta</span>
              {' · '}
              <span className="text-gray-800">Ganancia = Ingresos − Salarios − Materiales</span>
              {' · '}
              <span className="text-gray-800">Reparto antes de gastos indirectos del período</span>
            </span>
            <span className="text-gray-500">
              Productos inactivos sin movimiento (ej. Palmeritas) no se incluyen
            </span>
          </div>

          {/* 1. Resumen por Producto (misma tabla del Panel, calculada por recetas) */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
              <span>Resumen por Producto (Cálculo por Recetas — Unidades Producidas)</span>
              <span className="text-[11px] font-normal text-gray-500">
                Del {formatDate(fechaDesde)} al {formatDate(fechaHasta)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <th className="py-2 px-3">Producto</th>
                    <th className="py-2 px-3 text-right">Producido</th>
                    <th className="py-2 px-3 text-right">Vendido</th>
                    <th className="py-2 px-3 text-right">Ingresos</th>
                    <th className="py-2 px-3 text-right">Salarios</th>
                    <th className="py-2 px-3 text-right">Materiales</th>
                    <th className="py-2 px-3 text-right">Ganancia</th>
                    <th className="py-2 px-3 text-right">Margen</th>
                    <th className="py-2 px-3 text-center">Diferencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {panelEstudio.items.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-gray-500">
                        No hay producción ni ventas registradas en el período seleccionado.
                      </td>
                    </tr>
                  ) : (
                    panelEstudio.items.map((item) => (
                      <tr key={item.producto} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2 px-3 font-medium text-gray-900">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{item.producto}</span>
                            {!item.activo && (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                Inactivo
                              </span>
                            )}
                            <span
                              title={item.motivosEstado.join(' • ')}
                              className={`px-1.5 py-0.2 rounded text-[10px] font-semibold border ${statusBadgeClass(item.estadoCosteo)}`}
                            >
                              {item.estadoCosteo}
                            </span>
                          </div>
                          {item.costoMaterialUnitario !== null && (
                            <div className="text-[10px] text-gray-500 font-normal">
                              Receta: {formatNumber(item.costoMaterialUnitario)} /u
                              {item.merma > 0 ? ` · Merma: ${item.merma}` : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right text-gray-700">{item.producido}</td>
                        <td className="py-2 px-3 text-right text-gray-700">{item.vendido}</td>
                        <td className="py-2 px-3 text-right text-gray-800">{formatNumber(item.ingresos)}</td>
                        <td className="py-2 px-3 text-right text-gray-700">{formatNumber(item.salarios)}</td>
                        <td className="py-2 px-3 text-right font-medium text-amber-900">
                          {item.materiales !== null ? formatNumber(item.materiales) : 'Sin receta'}
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-semibold ${
                            item.ganancia === null
                              ? 'text-gray-400'
                              : item.ganancia >= 0
                              ? 'text-emerald-700'
                              : 'text-rose-700'
                          }`}
                        >
                          {item.ganancia !== null ? formatNumber(item.ganancia) : 'Pendiente'}
                        </td>
                        <td className="py-2 px-3 text-right text-gray-600">
                          {item.margen !== null ? `${(item.margen * 100).toFixed(1)}%` : '—'}
                        </td>
                        <td className="py-2 px-3 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                              item.diferencia > 0
                                ? 'bg-amber-100 text-amber-800'
                                : item.diferencia < 0
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {item.diferencia > 0 ? `+${item.diferencia}` : item.diferencia}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold text-gray-900 border-t-2 border-gray-300">
                    <td className="py-2 px-3">
                      TOTAL{panelEstudio.total.parcial ? ' (con receta)' : ''}
                    </td>
                    <td className="py-2 px-3 text-right">{panelEstudio.total.producido}</td>
                    <td className="py-2 px-3 text-right">{panelEstudio.total.vendido}</td>
                    <td className="py-2 px-3 text-right">{formatNumber(panelEstudio.total.ingresos)}</td>
                    <td className="py-2 px-3 text-right">{formatNumber(panelEstudio.total.salarios)}</td>
                    <td className="py-2 px-3 text-right text-amber-900">
                      {formatNumber(panelEstudio.total.materiales)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right ${
                        panelEstudio.total.ganancia >= 0 ? 'text-emerald-800' : 'text-rose-800'
                      }`}
                    >
                      {formatNumber(panelEstudio.total.ganancia)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {(panelEstudio.total.margen * 100).toFixed(1)}%
                    </td>
                    <td className="py-2 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                          panelEstudio.total.diferencia > 0
                            ? 'bg-amber-200 text-amber-900'
                            : panelEstudio.total.diferencia < 0
                            ? 'bg-rose-200 text-rose-900'
                            : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {panelEstudio.total.diferencia > 0
                          ? `+${panelEstudio.total.diferencia}`
                          : panelEstudio.total.diferencia}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <div className="px-3 py-2 bg-slate-50 border-t border-gray-200 text-[11px] text-gray-600 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Comparación rápida vs. Panel Oficial:</strong> Materiales Oficial:{' '}
                <span className="font-mono font-semibold text-gray-800">
                  {formatNumber(summary.materialesOficialInverso)}
                </span>
                {' · '}Ganancia Oficial:{' '}
                <span className="font-mono font-semibold text-emerald-700">
                  {formatNumber(summary.gananciaOficialPrevista)}
                </span>{' '}
                ({summary.margenOficialPct.toFixed(1)}%)
                {' · '}Diferencia en Ganancia:{' '}
                <span
                  className={`font-mono font-bold ${
                    panelEstudio.total.ganancia - summary.gananciaOficialPrevista >= 0
                      ? 'text-emerald-800'
                      : 'text-rose-700'
                  }`}
                >
                  {formatDelta(panelEstudio.total.ganancia - summary.gananciaOficialPrevista)}
                </span>
              </span>
              {panelEstudio.total.parcial && (
                <span className="text-amber-800 font-medium">
                  Excluido del total por falta de receta: {panelEstudio.total.productosPendientes.join(', ')}
                </span>
              )}
            </div>
          </div>

          {/* 2. Reparto de la ganancia del período (misma tabla del Panel, con ganancia por recetas antes de indirectos) */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
              <span>Reparto de la ganancia del período (Cálculo por Recetas — Antes de Gastos Indirectos)</span>
              <span className="text-[11px] text-gray-500 font-normal">
                Fondo: {(panelEstudio.reparto.fondoPct * 100).toFixed(0)}% | Admin:{' '}
                {(panelEstudio.reparto.administradorPct * 100).toFixed(0)}% | Dueños:{' '}
                {panelEstudio.reparto.duenos.join(' y ')}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-center border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <th className="py-2 px-3">Ganancia</th>
                    <th className="py-2 px-3 text-rose-600">(−) Fondo del negocio</th>
                    <th className="py-2 px-3">Queda</th>
                    <th className="py-2 px-3 text-rose-600">(−) Administrador</th>
                    <th className="py-2 px-3 font-bold text-gray-900">Para los dueños</th>
                    <th className="py-2 px-3 font-bold text-amber-800">Cada dueño</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  <tr className="text-sm font-semibold">
                    <td className="py-2.5 px-3 text-emerald-700 font-bold">
                      {formatNumber(panelEstudio.reparto.ganancia)}
                    </td>
                    <td className="py-2.5 px-3 text-rose-600 font-medium">
                      −{formatNumber(panelEstudio.reparto.fondo)}
                    </td>
                    <td className="py-2.5 px-3 text-gray-800">
                      {formatNumber(panelEstudio.reparto.queda)}
                    </td>
                    <td className="py-2.5 px-3 text-rose-600 font-medium">
                      −{formatNumber(panelEstudio.reparto.administrador)}
                    </td>
                    <td className="py-2.5 px-3 text-gray-900 font-bold">
                      {formatNumber(panelEstudio.reparto.paraDuenos)}
                    </td>
                    <td className="py-2.5 px-3 text-amber-800 font-black bg-amber-50/50">
                      {formatNumber(panelEstudio.reparto.cadaDueno)}
                    </td>
                  </tr>
                  <tr className="text-[11px] bg-slate-50/80 text-gray-600">
                    <td className="py-1.5 px-3 font-mono">
                      <span className="text-[10px] text-gray-400 mr-1">Oficial:</span>
                      {formatNumber(repartoOficialRef.ganancia)}
                    </td>
                    <td className="py-1.5 px-3 font-mono">
                      −{formatNumber(repartoOficialRef.fondo)}
                    </td>
                    <td className="py-1.5 px-3 font-mono">
                      {formatNumber(repartoOficialRef.queda)}
                    </td>
                    <td className="py-1.5 px-3 font-mono">
                      −{formatNumber(repartoOficialRef.administrador)}
                    </td>
                    <td className="py-1.5 px-3 font-mono">
                      {formatNumber(repartoOficialRef.paraDuenos)}
                    </td>
                    <td className="py-1.5 px-3 font-mono font-semibold text-gray-700">
                      {formatNumber(repartoOficialRef.cadaDueno)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="px-3 py-2 bg-amber-50/70 border-t border-amber-200 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Referencia informativa: los gastos indirectos operativos del período (Electricidad, Limpieza y Otros) suman{' '}
                <strong className="font-mono">{formatNumber(summary.costosIndirectosTotales)}</strong>.
              </span>
              <span className="font-mono font-semibold">
                Diferencia por dueño (Estudio − Oficial):{' '}
                {formatDelta(panelEstudio.reparto.cadaDueno - repartoOficialRef.cadaDueno)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: COMPARATIVA GENERAL                                            */}
      {/* ===================================================================== */}
      {activeTab === 'comparativa' && (
        <div className="space-y-4">
          {/* Tabla de Separación de Conceptos Económicos: Oficial vs Estudio */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-xs text-gray-800">
                Separación de Conceptos Económicos — Oficial vs. Estudio ({formatDate(fechaDesde)} al {formatDate(fechaHasta)})
              </span>
              <span className="text-[11px] text-gray-600">
                Cobertura de recetas sobre ingresos: <strong>{summary.coberturaCosteoPct.toFixed(1)}%</strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <th className="py-2 px-3">Concepto Económico</th>
                    <th className="py-2 px-3 text-right">Cálculo Oficial Actual</th>
                    <th className="py-2 px-3 text-right">Cálculo de Estudio</th>
                    <th className="py-2 px-3 text-right">Diferencia (Estudio − Oficial)</th>
                    <th className="py-2 px-3">Explicación Metodológica</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-gray-900">1. Ingresos por ventas</td>
                    <td className="py-2 px-3 text-right font-mono">{formatNumber(summary.ingresosTotales)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">
                      {formatNumber(summary.ingresosTotales)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-gray-500">0.00</td>
                    <td className="py-2 px-3 text-[11px] text-gray-600">
                      Efectivo: {formatNumber(summary.ingresosEfectivo)} | Transferencia: {formatNumber(summary.ingresosTransferencia)}
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-gray-900">2. Valor estimado de producción (a precio de venta)</td>
                    <td className="py-2 px-3 text-right font-mono">{formatNumber(summary.valorProduccionVenta)}</td>
                    <td className="py-2 px-3 text-right font-mono">{formatNumber(summary.valorProduccionVenta)}</td>
                    <td className="py-2 px-3 text-right font-mono text-gray-500">0.00</td>
                    <td className="py-2 px-3 text-[11px] text-gray-600">
                      En Producción figura como "Costo", pero representa cantidad producida × precio de venta vigente ({summary.unidadesProducidasDulces} brutos / {summary.unidadesNetasDulces} netos tras {summary.mermaTotalDulces} merma).
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-gray-900">3. Costo de materias primas (unidades vendidas)</td>
                    <td className="py-2 px-3 text-right font-mono text-rose-700">
                      {formatNumber(summary.materialesOficialInverso)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-amber-900">
                      {summary.costoMaterialesVendidoEstudio !== null
                        ? formatNumber(summary.costoMaterialesVendidoEstudio)
                        : 'Pendiente'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold">
                      {summary.costoMaterialesVendidoEstudio !== null
                        ? formatDelta(summary.costoMaterialesVendidoEstudio - summary.materialesOficialInverso)
                        : '—'}
                    </td>
                    <td className="py-2 px-3 text-[11px] text-gray-600">
                      Oficial usa fórmula inversa (Ingresos − Salarios − Ganancia prevista). Estudio usa recetas y precios reales de Almacén{summary.ingresosSinCostoReceta > 0 ? ` (faltan recetas en ${formatNumber(summary.ingresosSinCostoReceta)} de ingresos)` : ''}.
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-gray-900">4. Costo de materias primas (producción del período)</td>
                    <td className="py-2 px-3 text-right font-mono text-gray-400">No calculado</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                      {summary.costoMaterialesProducidoEstudio !== null
                        ? formatNumber(summary.costoMaterialesProducidoEstudio)
                        : 'Pendiente'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-gray-400">—</td>
                    <td className="py-2 px-3 text-[11px] text-gray-600">
                      Compras de Materias Primas y Materiales pagadas en Gastos del período: {formatNumber(summary.comprasMaterialesGastos)}.
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-gray-900">5. Mano de obra de producción (trabajadores)</td>
                    <td className="py-2 px-3 text-right font-mono">
                      {formatNumber(summary.salariosProduccionOficialPanel)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold">
                      {formatNumber(summary.salariosProduccionRealGastos)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-amber-800">
                      {formatDelta(summary.salariosProduccionRealGastos - summary.salariosProduccionOficialPanel)}
                    </td>
                    <td className="py-2 px-3 text-[11px] text-gray-600">
                      Dulces: {formatNumber(summary.salariosProduccionDulces)} | Masas: {formatNumber(summary.salariosProduccionMasas)} (Detalle Diario oficial suma {formatNumber(summary.salariosProduccionOficialDiario)}).
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-gray-900">6. Costos indirectos operativos</td>
                    <td className="py-2 px-3 text-right font-mono text-gray-400">No descontados</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-rose-700">
                      {formatNumber(summary.costosIndirectosTotales)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-rose-700">
                      +{formatNumber(summary.costosIndirectosTotales)}
                    </td>
                    <td className="py-2 px-3 text-[11px] text-gray-600">
                      Electricidad: {formatNumber(summary.costosIndirectosElectricidad)} | Limpieza: {formatNumber(summary.costosIndirectosLimpieza)} | Otros: {formatNumber(summary.costosIndirectosOtros)}.
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50 bg-emerald-50/30">
                    <td className="py-2 px-3 font-bold text-gray-900">7. Ganancia bruta (Prevista Oficial vs. Efectiva Estudio)</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                      {formatNumber(summary.gananciaOficialPrevista)} ({summary.margenOficialPct.toFixed(1)}%)
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-900">
                      {summary.gananciaBrutaEstudio !== null
                        ? `${formatNumber(summary.gananciaBrutaEstudio)} (${(summary.margenBrutoEstudioPct || 0).toFixed(1)}%)`
                        : 'Incompleto (faltan recetas)'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold">
                      {summary.gananciaBrutaEstudio !== null
                        ? formatDelta(summary.gananciaBrutaEstudio - summary.gananciaOficialPrevista)
                        : '—'}
                    </td>
                    <td className="py-2 px-3 text-[11px] text-gray-600">
                      Oficial usa cuota fija por unidad vendida. Estudio resta costo real de materiales vendidos y pago al trabajador.
                    </td>
                  </tr>

                  <tr className="hover:bg-slate-50 bg-slate-50/70">
                    <td className="py-2 px-3 font-bold text-gray-900">8. Ganancia neta operativa (antes de Admin y Dueños)</td>
                    <td className="py-2 px-3 text-right font-mono text-gray-400">No calculada</td>
                    <td className="py-2 px-3 text-right font-mono font-black text-slate-900">
                      {summary.gananciaNetaOperativaEstudio !== null
                        ? `${formatNumber(summary.gananciaNetaOperativaEstudio)} (${(summary.margenNetoOperativoEstudioPct || 0).toFixed(1)}%)`
                        : 'Incompleto (faltan recetas)'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold">
                      {summary.gananciaNetaOperativaEstudio !== null
                        ? formatDelta(summary.gananciaNetaOperativaEstudio - summary.gananciaOficialPrevista)
                        : '—'}
                    </td>
                    <td className="py-2 px-3 text-[11px] text-gray-600">
                      Ganancia bruta efectiva menos Electricidad, Limpieza y Otros. Salarios Admin/Dueños del período en Gastos: {formatNumber(summary.salariosAdministrativosYReparto)}.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Tabla Comparativa por Producto */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
              <span>Comparativa por Producto — Oficial vs. Estudio</span>
              <span className="text-[11px] font-normal text-gray-500">
                Estado de costeo: {summary.productosConCostoCompleto} Real | {summary.productosConCostoEstimado} Estimado | {summary.productosConCostoPendiente} Pendiente/Incompleto
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <th className="py-2 px-2.5">Producto</th>
                    <th className="py-2 px-2.5 text-center">Estado Costeo</th>
                    <th className="py-2 px-2.5 text-right">Prod. (Neto/Bruto)</th>
                    <th className="py-2 px-2.5 text-right">Vendido</th>
                    <th className="py-2 px-2.5 text-right">Ingresos</th>
                    <th className="py-2 px-2.5 text-right">Mat. Oficial (Inv.)</th>
                    <th className="py-2 px-2.5 text-right">Mat. Estudio (Receta)</th>
                    <th className="py-2 px-2.5 text-right">Salarios Prod.</th>
                    <th className="py-2 px-2.5 text-right">Gan. Oficial</th>
                    <th className="py-2 px-2.5 text-right">Gan. Bruta Estudio</th>
                    <th className="py-2 px-2.5 text-right">Dif. Ganancia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {productRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-6 text-center text-gray-500">
                        No hay operaciones de producción ni ventas en el período seleccionado.
                      </td>
                    </tr>
                  ) : (
                    productRows.map((row) => (
                      <tr key={row.producto} className="hover:bg-slate-50 transition-colors">
                        <td className="py-2 px-2.5 font-semibold text-gray-900">
                          <div>{row.producto}</div>
                          {row.merma > 0 && (
                            <div className="text-[10px] text-amber-700 font-normal">
                              Merma: {row.merma}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          <span
                            title={row.motivosEstado.join(' • ')}
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadgeClass(row.estadoCosteo)}`}
                          >
                            {row.estadoCosteo}
                          </span>
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-gray-700">
                          {row.merma > 0 ? `${row.producidoNeto} / ${row.producidoBruto}` : row.producidoBruto}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-gray-700">{row.vendido}</td>
                        <td className="py-2 px-2.5 text-right font-mono text-gray-900">
                          {formatNumber(row.ingresos)}
                        </td>
                        <td
                          className={`py-2 px-2.5 text-right font-mono ${
                            row.materialesOficialInverso < 0 ? 'text-rose-700 font-bold' : 'text-gray-600'
                          }`}
                        >
                          {formatNumber(row.materialesOficialInverso)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono font-semibold text-amber-900">
                          {formatOptionalNumber(row.costoMaterialesVendido, 'Pendiente')}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-gray-700">
                          {formatNumber(row.salariosProduccionReal)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-emerald-700">
                          {formatNumber(row.gananciaOficialPrevista)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono font-bold text-emerald-900">
                          {row.gananciaBrutaEstudio !== null
                            ? formatNumber(row.gananciaBrutaEstudio)
                            : 'Pendiente'}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono font-bold">
                          <span
                            className={
                              row.deltaGananciaBrutaVsPrevista === null
                                ? 'text-gray-400'
                                : row.deltaGananciaBrutaVsPrevista >= 0
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                            }
                          >
                            {formatDelta(row.deltaGananciaBrutaVsPrevista)}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: COSTEO POR RECETAS Y SIMULADOR LOCAL                           */}
      {/* ===================================================================== */}
      {activeTab === 'costeo' && (
        <div className="space-y-4">
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-xs text-gray-800">
                Costeo Unitario Real desde Recetas y Almacén (con simulador temporal para productos sin receta)
              </span>
              <span className="text-[11px] text-gray-500">
                Los valores simulados aquí solo se usan en esta pantalla de estudio y no modifican la base oficial.
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <th className="py-2 px-3">Producto</th>
                    <th className="py-2 px-3">Receta Vinculada</th>
                    <th className="py-2 px-3 text-center">Estado</th>
                    <th className="py-2 px-3 text-right">Mat. Unitario</th>
                    <th className="py-2 px-3 text-right">Adic. Receta</th>
                    <th className="py-2 px-3 text-right">Pago Trab.</th>
                    <th className="py-2 px-3 text-right">Precio Venta</th>
                    <th className="py-2 px-3 text-right">Gan. Prevista Oficial</th>
                    <th className="py-2 px-3 text-right">Gan. Bruta Estudio / u</th>
                    <th className="py-2 px-3 text-center">Simular Mat. / u</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {profiles.map((p) => (
                    <tr key={p.producto} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-bold text-gray-900">
                        <div>{p.producto}</div>
                        <div className="text-[10px] font-normal text-gray-500">
                          {p.motivosEstado[0] || 'Costo verificado'}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-gray-700">
                        {p.recetaVinculada ? (
                          <button
                            type="button"
                            onClick={() => setSelectedProfile(p)}
                            className="text-amber-800 hover:underline font-semibold text-left"
                          >
                            {p.recetaVinculada.recetaNombre} ({p.recetaVinculada.unidadesRinde} u.)
                          </button>
                        ) : (
                          <span className="text-gray-400 italic">Sin receta</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span
                          title={p.motivosEstado.join(' • ')}
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadgeClass(p.estadoCosteo)}`}
                        >
                          {p.estadoCosteo}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-gray-900">
                        {formatOptionalNumber(p.costoMaterialesUnitario, '—')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-gray-600">
                        {formatOptionalNumber(p.costoAdicionalRecetaUnitario, '—')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-gray-700">
                        {formatNumber(p.pagoTrabajador)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">
                        {formatNumber(p.precioVigente)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-emerald-700">
                        {formatNumber(p.gananciaPrevistaActual)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold">
                        {p.gananciaBrutaUnitariaEstudio !== null ? (
                          <span
                            className={
                              p.gananciaBrutaUnitariaEstudio >= 0 ? 'text-emerald-900' : 'text-rose-700'
                            }
                          >
                            {formatNumber(p.gananciaBrutaUnitariaEstudio)}
                            {p.margenBrutoUnitarioPct !== null && p.producto !== 'Masas'
                              ? ` (${p.margenBrutoUnitarioPct.toFixed(1)}%)`
                              : ''}
                          </span>
                        ) : (
                          <span className="text-gray-400">Pendiente</span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-center">
                        {p.producto !== 'Masas' ? (
                          <input
                            type="number"
                            step="any"
                            min="0"
                            placeholder="Opcional"
                            value={manualOverrides[p.producto] || ''}
                            onChange={(e) =>
                              setManualOverrides((prev) => ({
                                ...prev,
                                [p.producto]: e.target.value,
                              }))
                            }
                            className="w-24 h-7 px-2 text-right font-mono text-xs border border-gray-300 rounded bg-white focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                          />
                        ) : (
                          <span className="text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {selectedProfile && selectedProfile.recetaVinculada && (
            <div className="bg-white border border-amber-300 rounded-lg p-3.5 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between border-b border-amber-200 pb-2">
                <div>
                  <h4 className="font-bold text-xs text-gray-900">
                    Desglose vivo en Almacén — {selectedProfile.recetaVinculada.recetaNombre}
                  </h4>
                  <p className="text-[11px] text-gray-500">
                    Rinde: {selectedProfile.recetaVinculada.unidadesRinde} u. | Costo materiales lote: {formatNumber(selectedProfile.recetaVinculada.costoIngredientesReal)} | Adicional (+{selectedProfile.recetaVinculada.porcentajeAdicional}%): {formatNumber(selectedProfile.recetaVinculada.costoAdicional)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProfile(null)}
                  className="px-2.5 py-1 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded"
                >
                  Cerrar detalle
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                      <th className="py-1.5 px-2.5">Ingrediente</th>
                      <th className="py-1.5 px-2.5 text-right">Cantidad</th>
                      <th className="py-1.5 px-2.5 text-right">Stock Almacén</th>
                      <th className="py-1.5 px-2.5 text-right">Costo Guardado</th>
                      <th className="py-1.5 px-2.5 text-right">Costo Vivo Almacén</th>
                      <th className="py-1.5 px-2.5 text-center">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {selectedProfile.recetaVinculada.ingredientes.map((ing) => (
                      <tr key={ing.ingredienteId} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2.5 font-medium text-gray-900">
                          <div>{ing.nombre}</div>
                          {ing.observacion && (
                            <div className="text-[10px] text-amber-800">{ing.observacion}</div>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono">
                          {ing.cantidad} {ing.unidadMedida}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono">
                          {ing.tipo === 'receta' ? 'Sub-receta' : formatNumber(ing.existenciaActual)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-gray-500">
                          {formatNumber(ing.costoPorcionGuardado)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-bold text-gray-900">
                          {formatNumber(ing.costoPorcionAlmacen)}
                        </td>
                        <td className="py-1.5 px-2.5 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadgeClass(ing.estado)}`}
                          >
                            {ing.estado}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: DETALLE DIARIO Y CAJA                                          */}
      {/* ===================================================================== */}
      {activeTab === 'diario_caja' && (
        <div className="space-y-4">
          {/* Comparativa de Arqueo de Caja */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
              <span>Comparativa de Caja ({formatDate(cashComparison.fechaInicio)} al {formatDate(cashComparison.fechaCorte)})</span>
              <span className="text-[11px] font-normal text-gray-600">
                Saldo inicial: {formatNumber(cashComparison.saldoInicial)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <th className="py-2 px-3">Concepto de Caja</th>
                    <th className="py-2 px-3 text-right">Caja Oficial Actual</th>
                    <th className="py-2 px-3 text-right">Caja Estudio (Solo Efectivo)</th>
                    <th className="py-2 px-3 text-right">Diferencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  <tr>
                    <td className="py-2 px-3 font-medium text-gray-900">Ventas ingresadas a caja física</td>
                    <td className="py-2 px-3 text-right font-mono">{formatNumber(cashComparison.ventasCajaOficial)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">
                      {formatNumber(cashComparison.ventasEfectivoEstudio)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {formatDelta(cashComparison.ventasEfectivoEstudio - cashComparison.ventasCajaOficial)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-medium text-gray-900">Ventas por Transferencia (fuera de efectivo)</td>
                    <td className="py-2 px-3 text-right font-mono text-gray-400">Incluidas arriba</td>
                    <td className="py-2 px-3 text-right font-mono text-sky-800">
                      {formatNumber(cashComparison.ventasTransferenciaFueraCaja)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-gray-400">—</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-medium text-gray-900">Gastos en efectivo (incluyendo categoría "Otros")</td>
                    <td className="py-2 px-3 text-right font-mono">{formatNumber(cashComparison.gastosCajaOficial)}</td>
                    <td className="py-2 px-3 text-right font-mono font-bold text-rose-700">
                      {formatNumber(cashComparison.gastosEfectivoConOtrosEstudio)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-rose-700">
                      {formatDelta(cashComparison.gastosEfectivoConOtrosEstudio - cashComparison.gastosCajaOficial)}
                    </td>
                  </tr>
                  <tr className="bg-slate-50 font-bold">
                    <td className="py-2 px-3 text-gray-900">Saldo Final de Efectivo en Caja</td>
                    <td className="py-2 px-3 text-right font-mono text-gray-900">
                      {formatNumber(cashComparison.saldoFinalOficial)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-emerald-900">
                      {formatNumber(cashComparison.saldoFinalEstudio)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono ${
                        cashComparison.diferenciaSaldo === 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatDelta(cashComparison.diferenciaSaldo)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Control Separado de Cuentas: Caja Física (Efectivo) vs Cuenta Bancaria / Transferencias */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
              <span>
                Control Separado de Cuentas — Caja Física vs. Cuenta Bancaria / Transferencias ({formatDate(twoAccountReconciliation.acumulado.fechaInicio)} al {formatDate(twoAccountReconciliation.acumulado.fechaCorte)})
              </span>
              <span className="text-[11px] font-semibold text-emerald-900">
                Consolidado (Efectivo + Banco): {formatNumber(twoAccountReconciliation.acumulado.saldoConsolidadoTotal)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <th className="py-2 px-3">Cuenta / Medio</th>
                    <th className="py-2 px-3 text-right">Saldo Inicial</th>
                    <th className="py-2 px-3 text-right">Entradas Acum.</th>
                    <th className="py-2 px-3 text-right">Salidas Acum.</th>
                    <th className="py-2 px-3 text-right">Flujo Período ({formatDate(twoAccountReconciliation.periodo.fechaDesde)}–{formatDate(twoAccountReconciliation.periodo.fechaHasta)})</th>
                    <th className="py-2 px-3 text-right">Saldo Final Acum.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  <tr>
                    <td className="py-2 px-3 font-semibold text-emerald-900">
                      {twoAccountReconciliation.acumulado.cajaEfectivo.cuenta}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {formatNumber(twoAccountReconciliation.acumulado.cajaEfectivo.saldoInicial)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-emerald-800">
                      +{formatNumber(twoAccountReconciliation.acumulado.cajaEfectivo.entradasVentas)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-rose-700">
                      -{formatNumber(twoAccountReconciliation.acumulado.cajaEfectivo.salidasGastos)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {formatDelta(twoAccountReconciliation.periodo.cajaEfectivo.flujoNeto)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-black text-emerald-900">
                      {formatNumber(twoAccountReconciliation.acumulado.cajaEfectivo.saldoFinal)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-sky-900">
                      {twoAccountReconciliation.acumulado.cuentaBancaria.cuenta}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-gray-500">
                      {formatNumber(twoAccountReconciliation.acumulado.cuentaBancaria.saldoInicial)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-sky-800">
                      +{formatNumber(twoAccountReconciliation.acumulado.cuentaBancaria.entradasVentas)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-rose-700">
                      -{formatNumber(twoAccountReconciliation.acumulado.cuentaBancaria.salidasGastos)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {formatDelta(twoAccountReconciliation.periodo.cuentaBancaria.flujoNeto)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-black text-sky-900">
                      {formatNumber(twoAccountReconciliation.acumulado.cuentaBancaria.saldoFinal)}
                    </td>
                  </tr>
                  <tr className="bg-slate-50 font-bold">
                    <td className="py-2 px-3 text-gray-900">Total Consolidado (Sin Mezclar Cuentas)</td>
                    <td className="py-2 px-3 text-right font-mono">
                      {formatNumber(twoAccountReconciliation.acumulado.cajaEfectivo.saldoInicial)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-emerald-800">
                      +{formatNumber(twoAccountReconciliation.acumulado.ventasTotales)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-rose-700">
                      -{formatNumber(twoAccountReconciliation.acumulado.gastosTotales)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">
                      {formatDelta(twoAccountReconciliation.periodo.flujoNetoConsolidado)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-900">
                      {formatNumber(twoAccountReconciliation.acumulado.saldoConsolidadoTotal)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="px-3 py-2 bg-amber-50/70 border-t border-amber-200 text-[11px] text-amber-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                La Caja Física excluye transferencias y resta todos los gastos en efectivo (incluyendo &quot;Otros&quot;).
              </span>
              <span className="font-mono font-semibold">
                Diferencia Caja Física vs. Caja Oficial: {formatDelta(twoAccountReconciliation.acumulado.diferenciaCajaVsOficial)}
              </span>
            </div>
          </div>

          {/* Detalle Diario Comparado */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800">
              Detalle Diario Comparado — Oficial vs. Estudio
            </div>
            <div className="overflow-x-auto max-h-[440px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold z-10">
                  <tr>
                    <th className="py-2 px-2.5">Fecha</th>
                    <th className="py-2 px-2.5 text-right">Prod.</th>
                    <th className="py-2 px-2.5 text-right">Vend.</th>
                    <th className="py-2 px-2.5 text-right">Ingresos</th>
                    <th className="py-2 px-2.5 text-right">Sal. Oficial (c/Masas)</th>
                    <th className="py-2 px-2.5 text-right">Sal. Dulces / Masas</th>
                    <th className="py-2 px-2.5 text-right">Mat. Oficial (Inv.)</th>
                    <th className="py-2 px-2.5 text-right">Mat. Estudio (Vend.)</th>
                    <th className="py-2 px-2.5 text-right">Indirectos</th>
                    <th className="py-2 px-2.5 text-right">Gan. Oficial</th>
                    <th className="py-2 px-2.5 text-right">Gan. Neta Estudio</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {dailyRows.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-6 text-center text-gray-500">
                        Sin operaciones diarias en este rango.
                      </td>
                    </tr>
                  ) : (
                    dailyRows.map((d) => (
                      <tr key={d.fecha} className="hover:bg-slate-50">
                        <td className="py-1.5 px-2.5 font-medium text-gray-900 whitespace-nowrap">
                          {formatDate(d.fecha)} <span className="text-[10px] text-gray-400">{d.diaNombre.slice(0, 3)}</span>
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono">{d.unidProducidas}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono">{d.unidVendidas}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono">{formatNumber(d.ingresos)}</td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-gray-700">
                          {formatNumber(d.salariosOficialConMasas)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-gray-700">
                          {formatNumber(d.salariosDulces)}
                          {d.salariosMasas > 0 && (
                            <span className="text-[10px] text-amber-800 block">
                              +{formatNumber(d.salariosMasas)} Masas
                            </span>
                          )}
                        </td>
                        <td
                          className={`py-1.5 px-2.5 text-right font-mono ${
                            d.materialesOficialInverso < 0 ? 'text-rose-700 font-bold' : 'text-gray-600'
                          }`}
                        >
                          {formatNumber(d.materialesOficialInverso)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-amber-900">
                          {formatOptionalNumber(d.costoMaterialesVendidoEstudio, 'Pendiente')}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-gray-600">
                          {formatNumber(d.gastosIndirectosDia)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono text-emerald-700">
                          {formatNumber(d.gananciaOficialPrevista)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right font-mono font-bold text-emerald-900">
                          {formatOptionalNumber(d.gananciaNetaEstudio, 'Pendiente')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: REPARTOS Y HALLAZGOS                                           */}
      {/* ===================================================================== */}
      {activeTab === 'repartos' && (
        <div className="space-y-4">
          {/* Comparativa de Repartos Semanales */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
              <span>Comparativa de Reparto Semanal (conservando reglas comerciales 30% Fondo / 20% Admin)</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <th className="py-2 px-3">Semana</th>
                    <th className="py-2 px-3 text-center">Estado</th>
                    <th className="py-2 px-3 text-right">Base Oficial</th>
                    <th className="py-2 px-3 text-right">Gan. Bruta Estudio</th>
                    <th className="py-2 px-3 text-right">Gan. Neta Estudio</th>
                    <th className="py-2 px-3 text-right">Admin (Ofic. vs Est.)</th>
                    <th className="py-2 px-3 text-right">C/Dueño (Ofic. vs Est.)</th>
                    <th className="py-2 px-3 text-right">Dif. Base</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {repartoRows.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-medium text-gray-900 whitespace-nowrap">
                        {formatDate(r.desde)} — {formatDate(r.hasta)}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                            r.estado === 'Pagado'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {r.estado}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-emerald-700 font-semibold">
                        {formatNumber(r.gananciaOficial)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {formatOptionalNumber(r.gananciaBrutaEstudio, 'Pendiente')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                        {formatOptionalNumber(r.gananciaNetaEstudio, 'Pendiente')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-[11px]">
                        {formatNumber(r.adminOficial)} vs{' '}
                        <strong>{formatOptionalNumber(r.adminEstudioNeto, 'Pend.')}</strong>
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-[11px]">
                        {formatNumber(r.duenoOficial)} vs{' '}
                        <strong>{formatOptionalNumber(r.duenoEstudioNeto, 'Pend.')}</strong>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold">
                        {formatDelta(r.deltaGanancia)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Hallazgos Detectados Automáticamente */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800">
              Hallazgos de Auditoría Financiera Detectados en el Período
            </div>
            <div className="divide-y divide-gray-100">
              {findings.length === 0 ? (
                <div className="p-4 flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Sin discrepancias detectadas en el período seleccionado.</span>
                </div>
              ) : (
                findings.map((f) => (
                  <div key={f.id} className="p-3 flex items-start gap-2.5 text-xs">
                    {f.severidad === 'alta' ? (
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    ) : f.severidad === 'media' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-gray-900">{f.titulo}</span>
                        <span className="px-1.5 py-0.2 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          {f.categoria}
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-600 leading-relaxed">{f.detalle}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: PREPARACIÓN CONTABLE (CONCEPTUAL — SOLO LECTURA)               */}
      {/* ===================================================================== */}
      {activeTab === 'contabilidad' && (
        <div className="space-y-4">
          <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 text-xs text-indigo-950 flex items-start gap-2.5">
            <BookMarked className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">
                Preparación Contable Conceptual (Solo Lectura — No Escribe Asientos en Base de Datos)
              </div>
              <p className="text-[11px] text-indigo-900 leading-relaxed">
                Esta vista estructura el <strong>Plan de Cuentas</strong>, la <strong>Matriz de Partida Doble</strong> y una vista previa del <strong>Libro Diario y Balance de Comprobación</strong> para el período {formatDate(conceptualAccounting.fechaDesde)} al {formatDate(conceptualAccounting.fechaHasta)}, manteniendo intactos los cálculos y registros operativos actuales.
              </p>
            </div>
          </div>

          {/* Plan de Cuentas Propuesto */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800">
              1. Plan de Cuentas Base Propuesto ({conceptualAccounting.planCuentas.length} cuentas)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <th className="py-2 px-3 w-20">Código</th>
                    <th className="py-2 px-3">Cuenta Contable</th>
                    <th className="py-2 px-3 w-28">Tipo</th>
                    <th className="py-2 px-3 w-28">Naturaleza</th>
                    <th className="py-2 px-3">Fuente Operativa en TATAO</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {conceptualAccounting.planCuentas.map((c) => (
                    <tr key={c.codigo} className="hover:bg-slate-50">
                      <td className="py-1.5 px-3 font-mono font-bold text-slate-900">{c.codigo}</td>
                      <td className="py-1.5 px-3 font-medium text-gray-900">{c.nombre}</td>
                      <td className="py-1.5 px-3">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                          {c.tipo}
                        </span>
                      </td>
                      <td className="py-1.5 px-3 text-gray-600">{c.naturaleza}</td>
                      <td className="py-1.5 px-3 text-[11px] text-gray-600">{c.fuenteEnSistema}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Libro Diario Conceptual del Período */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex items-center justify-between gap-2">
              <span>2. Libro Diario Conceptual Resumido del Período</span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                  conceptualAccounting.cuadrado
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : 'bg-rose-100 text-rose-800 border-rose-300'
                }`}
              >
                {conceptualAccounting.cuadrado ? 'Partida Doble Cuadrada (Debe = Haber)' : 'Descuadre Detectado'}
              </span>
            </div>

            {conceptualAccounting.asientosPeriodo.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                No hay operaciones monetarias en el período seleccionado para generar asientos conceptuales.
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {conceptualAccounting.asientosPeriodo.map((asiento) => (
                  <div key={asiento.id} className="p-3 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white font-mono text-[10px] font-bold">
                          {asiento.referencia}
                        </span>
                        <span className="font-bold text-gray-900">{asiento.concepto}</span>
                      </div>
                      <span className="text-[11px] text-gray-500">{asiento.origen}</span>
                    </div>
                    <table className="w-full text-left border-collapse text-xs border border-gray-100 rounded">
                      <thead>
                        <tr className="bg-slate-50 text-gray-500 text-[11px]">
                          <th className="py-1 px-2.5">Cuenta</th>
                          <th className="py-1 px-2.5 text-right w-32">Debe</th>
                          <th className="py-1 px-2.5 text-right w-32">Haber</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {asiento.lineas.map((lin, idx) => (
                          <tr key={idx}>
                            <td className={`py-1 px-2.5 ${lin.haber > 0 ? 'pl-6 text-gray-700' : 'font-medium text-gray-900'}`}>
                              <span className="font-mono text-gray-500 mr-1.5">{lin.codigoCuenta}</span>
                              {lin.nombreCuenta}
                            </td>
                            <td className="py-1 px-2.5 text-right font-mono text-gray-900">
                              {lin.debe > 0 ? formatNumber(lin.debe) : '—'}
                            </td>
                            <td className="py-1 px-2.5 text-right font-mono text-gray-900">
                              {lin.haber > 0 ? formatNumber(lin.haber) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Balance de Comprobación Conceptual */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
            <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800">
              3. Balance de Comprobación Conceptual (Sumas y Saldos del Período)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                    <th className="py-2 px-3 w-20">Código</th>
                    <th className="py-2 px-3">Cuenta</th>
                    <th className="py-2 px-3 w-24">Tipo</th>
                    <th className="py-2 px-3 text-right w-32">Debe</th>
                    <th className="py-2 px-3 text-right w-32">Haber</th>
                    <th className="py-2 px-3 text-right w-32">Saldo Neto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {conceptualAccounting.balanceComprobacion.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-gray-500">
                        Sin movimientos para balancear en el rango seleccionado.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {conceptualAccounting.balanceComprobacion.map((row) => (
                        <tr key={row.codigo} className="hover:bg-slate-50">
                          <td className="py-1.5 px-3 font-mono font-bold text-slate-900">{row.codigo}</td>
                          <td className="py-1.5 px-3 font-medium text-gray-900">{row.nombre}</td>
                          <td className="py-1.5 px-3 text-[11px] text-gray-600">{row.tipo}</td>
                          <td className="py-1.5 px-3 text-right font-mono">{formatNumber(row.debe)}</td>
                          <td className="py-1.5 px-3 text-right font-mono">{formatNumber(row.haber)}</td>
                          <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-900">
                            {formatNumber(row.saldo)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-slate-900 text-white font-bold">
                        <td colSpan={3} className="py-2 px-3">Totales de Comprobación</td>
                        <td className="py-2 px-3 text-right font-mono text-amber-400">
                          {formatNumber(conceptualAccounting.totalDebe)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-amber-400">
                          {formatNumber(conceptualAccounting.totalHaber)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-emerald-400">
                          {conceptualAccounting.cuadrado ? 'Cuadrado' : 'Descuadre'}
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Matriz de Mapeo y Prerrequisitos */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
              <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800">
                4. Reglas de Mapeo Operación → Partida Doble
              </div>
              <div className="divide-y divide-gray-100 text-xs">
                {conceptualAccounting.matrizMapeo.map((m, i) => (
                  <div key={i} className="p-2.5 space-y-0.5">
                    <div className="font-semibold text-gray-900">{m.operacion}</div>
                    <div className="text-[11px] text-slate-700 font-mono">
                      Debe: {m.cuentaDebe} | Haber: {m.cuentaHaber}
                    </div>
                    <div className="text-[11px] text-gray-500">{m.observacion}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
              <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800">
                5. Prerrequisitos antes de Activar Contabilidad Formal
              </div>
              <ul className="p-3 space-y-2 text-xs text-gray-700">
                {conceptualAccounting.prerequisitosActivacion.map((req, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
