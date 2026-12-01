import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import {
  formatNumber,
  formatDate,
  calculateWeeklyFundCashHistory,
  calculateWarehouseTotalValue,
} from '../lib/calculations';
import { toISODate } from '../utils/dateUtils';
import { SlidersHorizontal, Wallet, Plus, Minus } from 'lucide-react';

const DIAS_CORTO = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

function getShortDayName(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  return DIAS_CORTO[d.getDay()] || '';
}

export const CashView: React.FC = () => {
  const {
    data,
    currentUserRole,
    updateReglasReparto,
    updateCajaConfig,
  } = useApp();

  const isAdmin = currentUserRole === 'Administrador';

  // Semanas expandidas (+)
  const [expandedWeeks, setExpandedWeeks] = useState<Record<string, boolean>>({});

  // Modal "Editar Saldo Inicial"
  const [isCajaModalOpen, setIsCajaModalOpen] = useState<boolean>(false);
  const [saldoInicialInput, setSaldoInicialInput] = useState<string>(
    String(data.caja?.saldoInicial ?? 0)
  );
  const [fechaInicioInput, setFechaInicioInput] = useState<string>(
    data.caja?.fechaInicio || '2026-09-21'
  );

  // Modal "Reglas de reparto"
  const [isRulesModalOpen, setIsRulesModalOpen] = useState<boolean>(false);
  const [fondoPctInput, setFondoPctInput] = useState<string>(
    String((data.meta.reparto?.fondoPct ?? 0.3) * 100)
  );
  const [adminPctInput, setAdminPctInput] = useState<string>(
    String((data.meta.reparto?.administradorPct ?? 0.2) * 100)
  );
  const [duenosInput, setDuenosInput] = useState<string>(
    (data.meta.reparto?.duenos ?? ['Tatao', 'Carlos']).join(', ')
  );

  const todayStr = toISODate(new Date());
  const fondoPct = data.meta.reparto?.fondoPct ?? 0.3;
  const fondoPctDisplay = Math.round(fondoPct * 1000) / 10;

  // 1. Arqueo Semanal de Caja (cierre cada sábado, semana Dom – Sáb)
  const {
    rows: weeklyRows,
    totales: weeklyTotales,
    saldoActual: currentEfectivoCaja,
  } = useMemo(() => {
    return calculateWeeklyFundCashHistory(
      data.caja,
      data.ventas,
      data.gastos,
      data.repartos,
      data.meta,
      todayStr
    );
  }, [data.caja, data.ventas, data.gastos, data.repartos, data.meta, todayStr]);

  const totalImporteAlmacen = useMemo(() => {
    return calculateWarehouseTotalValue(data.almacen);
  }, [data.almacen]);

  const efectivoRestanteTrasAlmacen = currentEfectivoCaja - totalImporteAlmacen;

  const orderedWeeklyRows = useMemo(() => {
    return [...weeklyRows].sort((a, b) => b.fecha.localeCompare(a.fecha));
  }, [weeklyRows]);

  const toggleWeekExpanded = (weekSunday: string) => {
    setExpandedWeeks((prev) => ({
      ...prev,
      [weekSunday]: !prev[weekSunday],
    }));
  };

  const handleSaveCajaConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    const parsedSaldo = parseFloat(saldoInicialInput);
    if (isNaN(parsedSaldo) || parsedSaldo < 0 || !fechaInicioInput) return;
    updateCajaConfig(parsedSaldo, fechaInicioInput);
    setIsCajaModalOpen(false);
  };

  // Handle save reparto rules
  const handleSaveRules = (e: React.FormEvent) => {
    e.preventDefault();
    const fPct = parseFloat(fondoPctInput) / 100;
    const aPct = parseFloat(adminPctInput) / 100;
    const dList = duenosInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (isNaN(fPct) || isNaN(aPct) || dList.length === 0) return;
    updateReglasReparto(fPct, aPct, dList);
    setIsRulesModalOpen(false);
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Action buttons inside view header bar */}
      <div className="flex flex-wrap justify-end gap-2">
        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              setSaldoInicialInput(String(data.caja?.saldoInicial ?? 0));
              setFechaInicioInput(data.caja?.fechaInicio || '2026-09-21');
              setIsCajaModalOpen(true);
            }}
            className="px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Wallet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Editar Saldo Inicial</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setFondoPctInput(String((data.meta.reparto?.fondoPct ?? 0.3) * 100));
            setAdminPctInput(String((data.meta.reparto?.administradorPct ?? 0.2) * 100));
            setDuenosInput((data.meta.reparto?.duenos ?? ['Tatao', 'Carlos']).join(', '));
            setIsRulesModalOpen(true);
          }}
          className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-gray-300 rounded-md flex items-center gap-1.5 shadow-2xs transition-colors"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600" />
          <span>Reglas de reparto</span>
        </button>
      </div>

      {/* Línea superior: Efectivo en caja menos Almacén */}
      <div className="p-2 bg-white border border-gray-200 rounded-lg shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-gray-500 uppercase tracking-wider text-[11px]">
            Efectivo en caja:
          </span>
          <span
            className={`text-base sm:text-lg font-black font-mono ${
              efectivoRestanteTrasAlmacen >= 0 ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {formatNumber(efectivoRestanteTrasAlmacen)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-600">
          <span>
            Saldo inicial:{' '}
            <strong className="text-gray-900 font-mono">{formatNumber(data.caja.saldoInicial)}</strong>
          </span>
          <span>
            +{fondoPctDisplay}% Fondo:{' '}
            <strong className="text-emerald-800 font-mono">+{formatNumber(weeklyTotales.aporteFondo)}</strong>
          </span>
          <span>
            Gastos:{' '}
            <strong className="text-rose-700 font-mono">{formatNumber(weeklyTotales.gastos)}</strong>
          </span>
          <span>
            Almacén:{' '}
            <strong className="text-amber-800 font-mono">{formatNumber(totalImporteAlmacen)}</strong>
          </span>
        </div>
      </div>

      {/* Arqueo Semanal de Caja (cada sábado) */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
        <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
          <span>Arqueo Semanal de Caja (Sábados)</span>
          <span className="text-[11px] text-gray-500 font-normal">
            Inicio: {formatDate(data.caja.fechaInicio)} — Pulsa <strong className="text-gray-700">+</strong> en cada semana para ver el desglose diario de gastos
          </span>
        </div>
        <div className="overflow-x-auto max-h-[580px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-slate-100 z-10 border-b-2 border-gray-300 shadow-2xs">
              {/* FILA TOTAL ARRIBA */}
              <tr className="bg-slate-200 font-black text-gray-900 border-b border-gray-300 text-[11px]">
                <td className="py-2 px-2 w-10 text-center" />
                <td className="py-2 px-3 font-bold">TOTALES ({weeklyRows.length} sem.)</td>
                <td className="py-2 px-3 text-right font-medium text-gray-500">—</td>
                <td className="py-2 px-3 text-right text-emerald-800 font-mono">
                  +{formatNumber(weeklyTotales.aporteFondo)}
                </td>
                <td
                  className="py-2 px-3 text-right text-rose-700 bg-rose-50/50 font-mono"
                  title={`Materiales: ${formatNumber(weeklyTotales.materiales)} | Limpieza: ${formatNumber(
                    weeklyTotales.limpieza
                  )} | Electricidad: ${formatNumber(weeklyTotales.electricidad)} | Otros: ${formatNumber(
                    weeklyTotales.otros
                  )}`}
                >
                  {formatNumber(weeklyTotales.gastos)}
                </td>
                <td className="py-2 px-3 text-right font-black text-emerald-900 bg-emerald-50/70 font-mono">
                  {formatNumber(currentEfectivoCaja)}
                </td>
              </tr>
              {/* Header Columns */}
              <tr className="text-gray-600 font-semibold text-[10px] uppercase">
                <th className="py-2 px-2 w-10 text-center" aria-label="Desplegar" />
                <th className="py-2 px-3">Fecha (Sábado)</th>
                <th className="py-2 px-3 text-right">Saldo Inicial</th>
                <th className="py-2 px-3 text-right text-emerald-800">+{fondoPctDisplay}% Fondo</th>
                <th className="py-2 px-3 text-right text-rose-700">
                  Gastos (Mat., Limp., Elec., Otros)
                </th>
                <th className="py-2 px-3 text-right font-bold text-gray-900">Saldo Final</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orderedWeeklyRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 px-3 text-center text-gray-500">
                    Aún no cierra el primer sábado desde la fecha de inicio ({formatDate(data.caja.fechaInicio)}).
                  </td>
                </tr>
              ) : (
                orderedWeeklyRows.map((row) => {
                  const isExpanded = !!expandedWeeks[row.fecha];
                  const breakdownParts: string[] = [];
                  if (row.desgloseGastos.materiales > 0) {
                    breakdownParts.push(`Materiales: ${formatNumber(row.desgloseGastos.materiales)}`);
                  }
                  if (row.desgloseGastos.limpieza > 0) {
                    breakdownParts.push(`Limpieza: ${formatNumber(row.desgloseGastos.limpieza)}`);
                  }
                  if (row.desgloseGastos.electricidad > 0) {
                    breakdownParts.push(`Electricidad: ${formatNumber(row.desgloseGastos.electricidad)}`);
                  }
                  if (row.desgloseGastos.otros > 0) {
                    breakdownParts.push(`Otros: ${formatNumber(row.desgloseGastos.otros)}`);
                  }
                  const breakdownTitle =
                    breakdownParts.length > 0
                      ? breakdownParts.join(' | ')
                      : 'Sin gastos de Materiales, Limpieza, Electricidad ni Otros en esta semana';

                  return (
                    <React.Fragment key={row.fecha}>
                      <tr className={`hover:bg-slate-50 transition-colors ${isExpanded ? 'bg-slate-50/80' : ''}`}>
                        <td className="py-2 px-2 text-center align-middle">
                          <button
                            type="button"
                            onClick={() => toggleWeekExpanded(row.fecha)}
                            className={`w-6 h-6 inline-flex items-center justify-center rounded border text-xs font-bold transition-colors ${
                              isExpanded
                                ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                                : 'bg-white text-slate-700 border-gray-300 hover:bg-slate-100'
                            }`}
                            title={
                              isExpanded
                                ? 'Ocultar desglose diario de gastos'
                                : 'Ver desglose diario de gastos (Dom – Sáb)'
                            }
                            aria-expanded={isExpanded}
                          >
                            {isExpanded ? <Minus className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          </button>
                        </td>
                        <td className="py-2 px-3 font-medium text-gray-900 whitespace-nowrap">
                          <div>Sáb {formatDate(row.fecha)}</div>
                          <div className="text-[10px] text-gray-500 font-normal">
                            Sem. {formatDate(row.semanaDesde)} – {formatDate(row.semanaHasta)}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right text-gray-700 font-mono">
                          {formatNumber(row.saldoInicial)}
                        </td>
                        <td
                          className="py-2 px-3 text-right font-semibold text-emerald-800 font-mono"
                          title={`Ganancia semanal: ${formatNumber(row.gananciaSemana)} × ${fondoPctDisplay}%`}
                        >
                          <div>+{formatNumber(row.aporteFondo)}</div>
                          <div className="text-[10px] text-gray-500 font-normal">
                            Gan: {formatNumber(row.gananciaSemana)}
                          </div>
                        </td>
                        <td
                          className="py-2 px-3 text-right font-medium text-rose-700 bg-rose-50/20 font-mono"
                          title={breakdownTitle}
                        >
                          {row.gastos > 0 ? formatNumber(row.gastos) : '0.00'}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-gray-900 bg-slate-50/30 font-mono">
                          {formatNumber(row.saldoFinal)}
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-amber-50/30">
                          <td colSpan={6} className="px-4 py-2.5 border-t border-b border-amber-200/70">
                            {row.gastosPorDia.length === 0 ? (
                              <div className="text-[11px] text-gray-500 italic py-1 pl-4">
                                No hubo gastos de Materiales, Limpieza, Electricidad ni Otros entre{' '}
                                {formatDate(row.semanaDesde)} y {formatDate(row.semanaHasta)}.
                              </div>
                            ) : (
                              <div className="bg-white border border-gray-200 rounded-md overflow-hidden shadow-2xs">
                                <div className="px-3 py-1.5 bg-slate-50 border-b border-gray-200 text-[11px] font-semibold text-slate-700 flex flex-wrap items-center justify-between gap-2">
                                  <span>
                                    Desglose de gastos por fecha ({formatDate(row.semanaDesde)} –{' '}
                                    {formatDate(row.semanaHasta)})
                                  </span>
                                  <span className="text-gray-500 font-normal">
                                    {row.gastosPorDia.length} fecha(s) con gasto
                                  </span>
                                </div>
                                <table className="w-full text-left border-collapse text-[11px]">
                                  <thead>
                                    <tr className="bg-slate-50/70 border-b border-gray-200 text-gray-600 uppercase text-[10px]">
                                      <th className="py-1.5 px-3">Fecha</th>
                                      <th className="py-1.5 px-3 text-right">Materiales</th>
                                      <th className="py-1.5 px-3 text-right">Limpieza</th>
                                      <th className="py-1.5 px-3 text-right">Electricidad</th>
                                      <th className="py-1.5 px-3 text-right">Otros</th>
                                      <th className="py-1.5 px-3 text-right font-bold text-rose-700">
                                        Total Fecha
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-gray-100">
                                    {row.gastosPorDia.map((dia) => (
                                      <tr key={dia.fecha} className="hover:bg-slate-50/80">
                                        <td className="py-1.5 px-3 font-medium text-gray-800 whitespace-nowrap">
                                          <div>
                                            {getShortDayName(dia.fecha)} {formatDate(dia.fecha)}
                                          </div>
                                          {dia.conceptos.length > 0 && (
                                            <div className="text-[10px] text-gray-500 font-normal">
                                              {dia.conceptos.join(', ')}
                                            </div>
                                          )}
                                        </td>
                                        <td className="py-1.5 px-3 text-right font-mono text-gray-700">
                                          {dia.materiales > 0 ? formatNumber(dia.materiales) : '—'}
                                        </td>
                                        <td className="py-1.5 px-3 text-right font-mono text-gray-700">
                                          {dia.limpieza > 0 ? formatNumber(dia.limpieza) : '—'}
                                        </td>
                                        <td className="py-1.5 px-3 text-right font-mono text-gray-700">
                                          {dia.electricidad > 0 ? formatNumber(dia.electricidad) : '—'}
                                        </td>
                                        <td className="py-1.5 px-3 text-right font-mono text-gray-700">
                                          {dia.otros > 0 ? formatNumber(dia.otros) : '—'}
                                        </td>
                                        <td className="py-1.5 px-3 text-right font-mono font-bold text-rose-700 bg-rose-50/20">
                                          {formatNumber(dia.total)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                  <tfoot>
                                    <tr className="bg-slate-50 border-t border-gray-200 font-bold text-gray-800">
                                      <td className="py-1.5 px-3">Total Semana</td>
                                      <td className="py-1.5 px-3 text-right font-mono">
                                        {formatNumber(row.desgloseGastos.materiales)}
                                      </td>
                                      <td className="py-1.5 px-3 text-right font-mono">
                                        {formatNumber(row.desgloseGastos.limpieza)}
                                      </td>
                                      <td className="py-1.5 px-3 text-right font-mono">
                                        {formatNumber(row.desgloseGastos.electricidad)}
                                      </td>
                                      <td className="py-1.5 px-3 text-right font-mono">
                                        {formatNumber(row.desgloseGastos.otros)}
                                      </td>
                                      <td className="py-1.5 px-3 text-right font-mono text-rose-800">
                                        {formatNumber(row.gastos)}
                                      </td>
                                    </tr>
                                  </tfoot>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Reglas de Reparto */}
      {isRulesModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-lg shadow-xl max-w-sm w-full p-4 space-y-3 animate-in fade-in duration-150">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <h3 className="font-bold text-sm text-gray-900">Reglas de Reparto de Ganancia</h3>
              <button
                type="button"
                onClick={() => setIsRulesModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRules} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 block mb-0.5">
                  Porcentaje Fondo del Negocio (%):
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  required
                  value={fondoPctInput}
                  onChange={(e) => setFondoPctInput(e.target.value)}
                  className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
                />
                <span className="text-[10px] text-gray-500 block mt-0.5">
                  Se descuenta primero de la ganancia total (ej. 30%).
                </span>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-0.5">
                  Porcentaje Administrador sobre lo que queda (%):
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  required
                  value={adminPctInput}
                  onChange={(e) => setAdminPctInput(e.target.value)}
                  className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
                />
                <span className="text-[10px] text-gray-500 block mt-0.5">
                  Se descuenta del saldo restante tras el fondo (ej. 20%).
                </span>
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-0.5">
                  Dueños (separados por coma):
                </label>
                <input
                  type="text"
                  required
                  value={duenosInput}
                  onChange={(e) => setDuenosInput(e.target.value)}
                  placeholder="Tatao, Carlos"
                  className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
                />
                <span className="text-[10px] text-gray-500 block mt-0.5">
                  El sobrante se divide a partes iguales entre ellos.
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsRulesModalOpen(false)}
                  className="px-3 py-1.5 font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded"
                >
                  Guardar Reglas
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Saldo Inicial (solo Administrador) */}
      {isAdmin && isCajaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-lg shadow-xl max-w-xs w-full p-4 space-y-3 animate-in fade-in duration-150">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <h3 className="font-bold text-sm text-gray-900">Saldo Inicial de Caja</h3>
              <button
                type="button"
                onClick={() => setIsCajaModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveCajaConfig} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-gray-700 block mb-0.5">
                  Saldo Inicial ($):
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  autoFocus
                  value={saldoInicialInput}
                  onChange={(e) => setSaldoInicialInput(e.target.value)}
                  className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-emerald-500 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-0.5">
                  Fecha de Inicio:
                </label>
                <input
                  type="date"
                  required
                  value={fechaInicioInput}
                  onChange={(e) => setFechaInicioInput(e.target.value)}
                  className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-emerald-500"
                />
                <span className="text-[10px] text-gray-500 block mt-0.5">
                  El arqueo semanal (de domingo a sábado) se calculará a partir de esta fecha.
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsCajaModalOpen(false)}
                  className="px-3 py-1.5 font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded"
                >
                  Guardar Saldo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
