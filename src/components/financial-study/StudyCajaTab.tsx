import React from 'react';
import { formatDate, formatNumber } from '../../lib/calculations';
import {
  CashComparisonResult,
  DailyComparisonRow,
  TwoAccountReconciliation,
} from '../../lib/financialAnalysis';
import { formatDelta, formatOptionalNumber } from './studyFormatters';

interface StudyCajaTabProps {
  cashComparison: CashComparisonResult;
  twoAccountReconciliation: TwoAccountReconciliation;
  dailyRows: DailyComparisonRow[];
}

export const StudyCajaTab: React.FC<StudyCajaTabProps> = ({
  cashComparison,
  twoAccountReconciliation,
  dailyRows,
}) => {
  return (
    <div className="space-y-4">
      {/* Comparativa de Arqueo de Caja */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
        <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
          <span>
            Comparativa de Caja ({formatDate(cashComparison.fechaInicio)} al{' '}
            {formatDate(cashComparison.fechaCorte)})
          </span>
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
                <td className="py-2 px-3 font-medium text-gray-900">
                  Ventas ingresadas a caja física
                </td>
                <td className="py-2 px-3 text-right font-mono">
                  {formatNumber(cashComparison.ventasCajaOficial)}
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">
                  {formatNumber(cashComparison.ventasEfectivoEstudio)}
                </td>
                <td className="py-2 px-3 text-right font-mono">
                  {formatDelta(
                    cashComparison.ventasEfectivoEstudio - cashComparison.ventasCajaOficial
                  )}
                </td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-medium text-gray-900">
                  Ventas por Transferencia (fuera de efectivo)
                </td>
                <td className="py-2 px-3 text-right font-mono text-gray-400">Incluidas arriba</td>
                <td className="py-2 px-3 text-right font-mono text-sky-800">
                  {formatNumber(cashComparison.ventasTransferenciaFueraCaja)}
                </td>
                <td className="py-2 px-3 text-right font-mono text-gray-400">—</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-medium text-gray-900">
                  Gastos en efectivo (incluyendo categoría &quot;Otros&quot;)
                </td>
                <td className="py-2 px-3 text-right font-mono">
                  {formatNumber(cashComparison.gastosCajaOficial)}
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold text-rose-700">
                  {formatNumber(cashComparison.gastosEfectivoConOtrosEstudio)}
                </td>
                <td className="py-2 px-3 text-right font-mono text-rose-700">
                  {formatDelta(
                    cashComparison.gastosEfectivoConOtrosEstudio - cashComparison.gastosCajaOficial
                  )}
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
            Control Separado de Cuentas — Caja Física vs. Cuenta Bancaria / Transferencias (
            {formatDate(twoAccountReconciliation.acumulado.fechaInicio)} al{' '}
            {formatDate(twoAccountReconciliation.acumulado.fechaCorte)})
          </span>
          <span className="text-[11px] font-semibold text-emerald-900">
            Consolidado (Efectivo + Banco):{' '}
            {formatNumber(twoAccountReconciliation.acumulado.saldoConsolidadoTotal)}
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
                <th className="py-2 px-3 text-right">
                  Flujo Período ({formatDate(twoAccountReconciliation.periodo.fechaDesde)}–
                  {formatDate(twoAccountReconciliation.periodo.fechaHasta)})
                </th>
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
            La Caja Física excluye transferencias y resta todos los gastos en efectivo (incluyendo
            &quot;Otros&quot;).
          </span>
          <span className="font-mono font-semibold">
            Diferencia Caja Física vs. Caja Oficial:{' '}
            {formatDelta(twoAccountReconciliation.acumulado.diferenciaCajaVsOficial)}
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
                      {formatDate(d.fecha)}{' '}
                      <span className="text-[10px] text-gray-400">{d.diaNombre.slice(0, 3)}</span>
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono">{d.unidProducidas}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono">{d.unidVendidas}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono">
                      {formatNumber(d.ingresos)}
                    </td>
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
  );
};
