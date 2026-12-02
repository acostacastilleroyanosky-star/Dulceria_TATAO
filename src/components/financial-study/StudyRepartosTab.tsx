import React from 'react';
import { formatDate, formatNumber } from '../../lib/calculations';
import { FinancialAuditFinding, RepartoComparisonRow } from '../../lib/financialAnalysis';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { formatDelta, formatOptionalNumber } from './studyFormatters';

interface StudyRepartosTabProps {
  repartoRows: RepartoComparisonRow[];
  findings: FinancialAuditFinding[];
}

export const StudyRepartosTab: React.FC<StudyRepartosTabProps> = ({ repartoRows, findings }) => {
  return (
    <div className="space-y-4">
      {/* Comparativa de Repartos Semanales */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
        <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 font-bold text-xs text-gray-800 flex flex-wrap items-center justify-between gap-2">
          <span>
            Comparativa de Reparto Semanal (conservando reglas comerciales 30% Fondo / 20% Admin)
          </span>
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
  );
};
