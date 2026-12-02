import React from 'react';
import { formatDate, formatNumber } from '../../lib/calculations';
import { PeriodComparisonSummary, ProductComparisonRow } from '../../lib/financialAnalysis';
import { formatDelta, formatOptionalNumber, statusBadgeClass } from './studyFormatters';

interface StudyComparativaTabProps {
  fechaDesde: string;
  fechaHasta: string;
  summary: PeriodComparisonSummary;
  productRows: ProductComparisonRow[];
}

export const StudyComparativaTab: React.FC<StudyComparativaTabProps> = ({
  fechaDesde,
  fechaHasta,
  summary,
  productRows,
}) => {
  return (
    <div className="space-y-4">
      {/* Tabla de Separación de Conceptos Económicos: Oficial vs Estudio */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
        <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-xs text-gray-800">
            Separación de Conceptos Económicos — Oficial vs. Estudio ({formatDate(fechaDesde)} al{' '}
            {formatDate(fechaHasta)})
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
                <td className="py-2 px-3 text-right font-mono">
                  {formatNumber(summary.ingresosTotales)}
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">
                  {formatNumber(summary.ingresosTotales)}
                </td>
                <td className="py-2 px-3 text-right font-mono text-gray-500">0.00</td>
                <td className="py-2 px-3 text-[11px] text-gray-600">
                  Efectivo: {formatNumber(summary.ingresosEfectivo)} | Transferencia:{' '}
                  {formatNumber(summary.ingresosTransferencia)}
                </td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="py-2 px-3 font-semibold text-gray-900">
                  2. Valor estimado de producción (a precio de venta)
                </td>
                <td className="py-2 px-3 text-right font-mono">
                  {formatNumber(summary.valorProduccionVenta)}
                </td>
                <td className="py-2 px-3 text-right font-mono">
                  {formatNumber(summary.valorProduccionVenta)}
                </td>
                <td className="py-2 px-3 text-right font-mono text-gray-500">0.00</td>
                <td className="py-2 px-3 text-[11px] text-gray-600">
                  En Producción figura como "Costo", pero representa cantidad producida × precio de
                  venta vigente ({summary.unidadesProducidasDulces} brutos /{' '}
                  {summary.unidadesNetasDulces} netos tras {summary.mermaTotalDulces} merma).
                </td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="py-2 px-3 font-semibold text-gray-900">
                  3. Costo de materias primas (unidades vendidas)
                </td>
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
                    ? formatDelta(
                        summary.costoMaterialesVendidoEstudio - summary.materialesOficialInverso
                      )
                    : '—'}
                </td>
                <td className="py-2 px-3 text-[11px] text-gray-600">
                  Oficial usa fórmula inversa (Ingresos − Salarios − Ganancia prevista). Estudio usa
                  recetas y precios reales de Almacén
                  {summary.ingresosSinCostoReceta > 0
                    ? ` (faltan recetas en ${formatNumber(summary.ingresosSinCostoReceta)} de ingresos)`
                    : ''}
                  .
                </td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="py-2 px-3 font-semibold text-gray-900">
                  4. Costo de materias primas (producción del período)
                </td>
                <td className="py-2 px-3 text-right font-mono text-gray-400">No calculado</td>
                <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                  {summary.costoMaterialesProducidoEstudio !== null
                    ? formatNumber(summary.costoMaterialesProducidoEstudio)
                    : 'Pendiente'}
                </td>
                <td className="py-2 px-3 text-right font-mono text-gray-400">—</td>
                <td className="py-2 px-3 text-[11px] text-gray-600">
                  Compras de Materias Primas y Materiales pagadas en Gastos del período:{' '}
                  {formatNumber(summary.comprasMaterialesGastos)}.
                </td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="py-2 px-3 font-semibold text-gray-900">
                  5. Mano de obra de producción (trabajadores)
                </td>
                <td className="py-2 px-3 text-right font-mono">
                  {formatNumber(summary.salariosProduccionOficialPanel)}
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold">
                  {formatNumber(summary.salariosProduccionRealGastos)}
                </td>
                <td className="py-2 px-3 text-right font-mono font-semibold text-amber-800">
                  {formatDelta(
                    summary.salariosProduccionRealGastos - summary.salariosProduccionOficialPanel
                  )}
                </td>
                <td className="py-2 px-3 text-[11px] text-gray-600">
                  Dulces: {formatNumber(summary.salariosProduccionDulces)} | Masas:{' '}
                  {formatNumber(summary.salariosProduccionMasas)} (Detalle Diario oficial suma{' '}
                  {formatNumber(summary.salariosProduccionOficialDiario)}).
                </td>
              </tr>

              <tr className="hover:bg-slate-50">
                <td className="py-2 px-3 font-semibold text-gray-900">
                  6. Costos indirectos operativos
                </td>
                <td className="py-2 px-3 text-right font-mono text-gray-400">No descontados</td>
                <td className="py-2 px-3 text-right font-mono font-bold text-rose-700">
                  {formatNumber(summary.costosIndirectosTotales)}
                </td>
                <td className="py-2 px-3 text-right font-mono text-rose-700">
                  +{formatNumber(summary.costosIndirectosTotales)}
                </td>
                <td className="py-2 px-3 text-[11px] text-gray-600">
                  Electricidad: {formatNumber(summary.costosIndirectosElectricidad)} | Limpieza:{' '}
                  {formatNumber(summary.costosIndirectosLimpieza)} | Otros:{' '}
                  {formatNumber(summary.costosIndirectosOtros)}.
                </td>
              </tr>

              <tr className="hover:bg-slate-50 bg-emerald-50/30">
                <td className="py-2 px-3 font-bold text-gray-900">
                  7. Ganancia bruta (Prevista Oficial vs. Efectiva Estudio)
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                  {formatNumber(summary.gananciaOficialPrevista)} (
                  {summary.margenOficialPct.toFixed(1)}%)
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
                  Oficial usa cuota fija por unidad vendida. Estudio resta costo real de materiales
                  vendidos y pago al trabajador.
                </td>
              </tr>

              <tr className="hover:bg-slate-50 bg-slate-50/70">
                <td className="py-2 px-3 font-bold text-gray-900">
                  8. Ganancia neta operativa (antes de Admin y Dueños)
                </td>
                <td className="py-2 px-3 text-right font-mono text-gray-400">No calculada</td>
                <td className="py-2 px-3 text-right font-mono font-black text-slate-900">
                  {summary.gananciaNetaOperativaEstudio !== null
                    ? `${formatNumber(summary.gananciaNetaOperativaEstudio)} (${(summary.margenNetoOperativoEstudioPct || 0).toFixed(1)}%)`
                    : 'Incompleto (faltan recetas)'}
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold">
                  {summary.gananciaNetaOperativaEstudio !== null
                    ? formatDelta(
                        summary.gananciaNetaOperativaEstudio - summary.gananciaOficialPrevista
                      )
                    : '—'}
                </td>
                <td className="py-2 px-3 text-[11px] text-gray-600">
                  Ganancia bruta efectiva menos Electricidad, Limpieza y Otros. Salarios Admin/Dueños
                  del período en Gastos: {formatNumber(summary.salariosAdministrativosYReparto)}.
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
            Estado de costeo: {summary.productosConCostoCompleto} Real |{' '}
            {summary.productosConCostoEstimado} Estimado | {summary.productosConCostoPendiente}{' '}
            Pendiente/Incompleto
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
                      {row.merma > 0
                        ? `${row.producidoNeto} / ${row.producidoBruto}`
                        : row.producidoBruto}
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
  );
};
