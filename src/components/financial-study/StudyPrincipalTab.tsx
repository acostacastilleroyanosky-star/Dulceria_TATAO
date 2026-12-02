import React from 'react';
import { calculateReparto, formatDate, formatNumber } from '../../lib/calculations';
import { PeriodComparisonSummary, StudyPanelSummary } from '../../lib/financialAnalysis';
import { formatDelta, statusBadgeClass } from './studyFormatters';

interface StudyPrincipalTabProps {
  fechaDesde: string;
  fechaHasta: string;
  panelEstudio: StudyPanelSummary;
  summary: PeriodComparisonSummary;
  repartoOficialRef: ReturnType<typeof calculateReparto>;
}

export const StudyPrincipalTab: React.FC<StudyPrincipalTabProps> = ({
  fechaDesde,
  fechaHasta,
  panelEstudio,
  summary,
  repartoOficialRef,
}) => {
  return (
    <div className="space-y-4">
      {/* Cinta metodológica */}
      <div className="bg-white border border-gray-200 rounded-lg px-3 py-2 shadow-2xs text-[11px] text-gray-600 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>Fórmulas de Estudio:</strong>{' '}
          <span className="text-gray-800">
            Materiales = Unid. producidas × Costo unitario de receta
          </span>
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
                    <td className="py-2 px-3 text-right text-gray-800">
                      {formatNumber(item.ingresos)}
                    </td>
                    <td className="py-2 px-3 text-right text-gray-700">
                      {formatNumber(item.salarios)}
                    </td>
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
                <td className="py-2 px-3 text-right">
                  {formatNumber(panelEstudio.total.ingresos)}
                </td>
                <td className="py-2 px-3 text-right">
                  {formatNumber(panelEstudio.total.salarios)}
                </td>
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

      {/* 2. Reparto de la ganancia del período */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
        <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
          <span>
            Reparto de la ganancia del período (Cálculo por Recetas — Antes de Gastos Indirectos)
          </span>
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
                <td className="py-1.5 px-3 font-mono">−{formatNumber(repartoOficialRef.fondo)}</td>
                <td className="py-1.5 px-3 font-mono">{formatNumber(repartoOficialRef.queda)}</td>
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
            Referencia informativa: los gastos indirectos operativos del período (Electricidad,
            Limpieza y Otros) suman{' '}
            <strong className="font-mono">{formatNumber(summary.costosIndirectosTotales)}</strong>.
          </span>
          <span className="font-mono font-semibold">
            Diferencia por dueño (Estudio − Oficial):{' '}
            {formatDelta(panelEstudio.reparto.cadaDueno - repartoOficialRef.cadaDueno)}
          </span>
        </div>
      </div>
    </div>
  );
};
