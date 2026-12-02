import React from 'react';
import { formatDate, formatNumber } from '../../lib/calculations';
import { ConceptualAccountingPreview } from '../../lib/financialAnalysis';
import { BookMarked, CheckCircle2 } from 'lucide-react';

interface StudyContabilidadTabProps {
  conceptualAccounting: ConceptualAccountingPreview;
}

export const StudyContabilidadTab: React.FC<StudyContabilidadTabProps> = ({
  conceptualAccounting,
}) => {
  return (
    <div className="space-y-4">
      <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 text-xs text-indigo-950 flex items-start gap-2.5">
        <BookMarked className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-bold">
            Preparación Contable Conceptual (Solo Lectura — No Escribe Asientos en Base de Datos)
          </div>
          <p className="text-[11px] text-indigo-900 leading-relaxed">
            Esta vista estructura el <strong>Plan de Cuentas</strong>, la{' '}
            <strong>Matriz de Partida Doble</strong> y una vista previa del{' '}
            <strong>Libro Diario y Balance de Comprobación</strong> para el período{' '}
            {formatDate(conceptualAccounting.fechaDesde)} al{' '}
            {formatDate(conceptualAccounting.fechaHasta)}, manteniendo intactos los cálculos y
            registros operativos actuales.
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
            {conceptualAccounting.cuadrado
              ? 'Partida Doble Cuadrada (Debe = Haber)'
              : 'Descuadre Detectado'}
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
                        <td
                          className={`py-1 px-2.5 ${
                            lin.haber > 0 ? 'pl-6 text-gray-700' : 'font-medium text-gray-900'
                          }`}
                        >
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
                      <td className="py-1.5 px-3 font-mono font-bold text-slate-900">
                        {row.codigo}
                      </td>
                      <td className="py-1.5 px-3 font-medium text-gray-900">{row.nombre}</td>
                      <td className="py-1.5 px-3 text-[11px] text-gray-600">{row.tipo}</td>
                      <td className="py-1.5 px-3 text-right font-mono">
                        {formatNumber(row.debe)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono">
                        {formatNumber(row.haber)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-900">
                        {formatNumber(row.saldo)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-900 text-white font-bold">
                    <td colSpan={3} className="py-2 px-3">
                      Totales de Comprobación
                    </td>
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
  );
};
