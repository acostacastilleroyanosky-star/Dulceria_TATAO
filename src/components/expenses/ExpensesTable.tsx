import React from 'react';
import {
  formatNumber,
  formatDate,
  getUserDisplayName,
  formatAuditTimestamp,
} from '../../lib/calculations';
import { Plus, Trash2, Edit2, Lock } from 'lucide-react';
import { DisplayGastoRow } from './expensesTypes';

interface ExpensesTableProps {
  totalRowsCount: number;
  paginatedRows: DisplayGastoRow[];
  currentPage: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onOpenNew: () => void;
  onOpenEdit: (item: DisplayGastoRow) => void;
  onDeleteGasto: (id: string) => void;
}

export const ExpensesTable: React.FC<ExpensesTableProps> = ({
  totalRowsCount,
  paginatedRows,
  currentPage,
  pageSize,
  totalPages,
  onPageChange,
  onOpenNew,
  onOpenEdit,
  onDeleteGasto,
}) => {
  return (
    <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
              <th className="py-2 px-3 w-12 text-center">No.</th>
              <th className="py-2 px-3 w-28">Fecha</th>
              <th className="py-2 px-3 w-32">Categoría</th>
              <th className="py-2 px-3">Concepto</th>
              <th className="py-2 px-3 w-28">Pago</th>
              <th className="py-2 px-3 text-right w-32">Importe</th>
              <th className="py-2 px-3 w-36">Usuario / Registro</th>
              <th className="py-2 px-3 text-center w-28">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {paginatedRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-gray-500">
                  <p className="text-xs">No hay gastos registrados en este período.</p>
                  <button
                    type="button"
                    onClick={onOpenNew}
                    className="mt-2 text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Registrar nuevo gasto
                  </button>
                </td>
              </tr>
            ) : (
              paginatedRows.map((item, index) => {
                const consecutive = (currentPage - 1) * pageSize + index + 1;
                const isReadOnly = !!item.generadoPor;
                const isAnnulled = item.estadoRegistro === 'Anulado';

                return (
                  <tr
                    key={item.keyId}
                    className={`transition-colors ${
                      isAnnulled ? 'bg-rose-50/40 text-gray-500' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2 px-3 text-center text-gray-400 font-mono text-[11px]">
                      {consecutive}
                    </td>
                    <td className="py-2 px-3 text-gray-800">{formatDate(item.fecha)}</td>
                    <td className="py-2 px-3">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          item.categoria === 'Salarios'
                            ? 'bg-blue-50 text-blue-800'
                            : item.categoria === 'Materias Primas'
                            ? 'bg-purple-50 text-purple-800'
                            : item.categoria === 'Materiales'
                            ? 'bg-amber-50 text-amber-800'
                            : item.categoria === 'Electricidad'
                            ? 'bg-yellow-50 text-yellow-800'
                            : item.categoria === 'Limpieza'
                            ? 'bg-teal-50 text-teal-800'
                            : 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {item.categoria}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-medium text-gray-900">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={isAnnulled ? 'line-through text-rose-700' : ''}>
                          {item.concepto}
                        </span>
                        {isAnnulled && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                            Anulado
                          </span>
                        )}
                        {isReadOnly && item.concepto !== 'Salario trabajadores' && (
                          <span className="text-[10px] px-1 py-0.2 rounded bg-gray-100 text-gray-500 font-normal italic flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" />
                            Generado por {item.generadoPor}
                          </span>
                        )}
                      </div>
                      {item.subdetalle && item.concepto !== 'Salario trabajadores' && (
                        <div className="text-[10px] text-gray-600 italic mt-0.5">
                          {item.subdetalle}
                        </div>
                      )}
                      {(item.referenciaDocumental || item.loteId || item.repartoId) && (
                        <div className="text-[10px] text-gray-500 italic mt-0.5 flex flex-wrap gap-2">
                          {item.referenciaDocumental && (
                            <span>Ref: {item.referenciaDocumental}</span>
                          )}
                          {item.loteId && (
                            <span className="font-mono text-indigo-700">Lote: {item.loteId}</span>
                          )}
                          {item.repartoId && (
                            <span className="font-mono text-indigo-700">
                              Reparto: {item.repartoId}
                            </span>
                          )}
                        </div>
                      )}
                      {isAnnulled && (item.anuladoPor || item.motivoAnulacion) && (
                        <div className="text-[10px] text-rose-700 mt-0.5">
                          Anulado{item.anuladoPor ? ` por ${getUserDisplayName(item.anuladoPor)}` : ''}
                          {item.motivoAnulacion ? `: ${item.motivoAnulacion}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-gray-700">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                          item.formaPago === 'Efectivo'
                            ? 'bg-emerald-50 text-emerald-800'
                            : 'bg-indigo-50 text-indigo-800'
                        }`}
                      >
                        {item.formaPago}
                      </span>
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-bold ${
                        isAnnulled ? 'line-through text-rose-700' : 'text-gray-900'
                      }`}
                    >
                      {formatNumber(item.importe)}
                    </td>
                    <td className="py-2 px-3 text-gray-700 font-mono text-[11px]">
                      <div className="font-bold text-slate-900">
                        {getUserDisplayName(item.usuarioResponsable || item.modificadoPor)}
                      </div>
                      <div className="text-[10px] text-gray-500">
                        {item.modificadoPor
                          ? `Act: ${formatAuditTimestamp(item.fechaModificacion)}`
                          : `Reg: ${formatAuditTimestamp(item.fechaRegistro, item.fecha)}`}
                      </div>
                      {isAnnulled && item.anuladoPor && (
                        <div className="text-[10px] text-rose-700">
                          Anul: {getUserDisplayName(item.anuladoPor)} ({formatAuditTimestamp(item.fechaAnulacion)})
                        </div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-center">
                      {isAnnulled ? (
                        <span className="text-[10px] font-semibold text-rose-700 italic">
                          Anulado
                        </span>
                      ) : isReadOnly ? (
                        <span className="text-[11px] text-gray-500 italic">Solo lectura</span>
                      ) : (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenEdit(item)}
                            className="p-1 text-gray-500 hover:text-amber-600 rounded transition-colors cursor-pointer"
                            title="Editar gasto"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteGasto(item.keyId)}
                            className="p-1 text-gray-500 hover:text-rose-600 rounded transition-colors cursor-pointer"
                            title="Anular gasto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination controls */}
      {totalPages > 1 && (
        <div className="px-3 py-2 bg-slate-50 border-t border-gray-200 flex items-center justify-between text-xs text-gray-600">
          <span>
            Total: {totalRowsCount} renglones (Página {currentPage} de {totalPages})
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={currentPage === 1}
              onClick={() => onPageChange(Math.max(1, currentPage - 1))}
              className="px-2 py-1 border border-gray-300 rounded bg-white disabled:opacity-40 hover:bg-gray-100 cursor-pointer"
            >
              Anterior
            </button>
            <button
              type="button"
              disabled={currentPage === totalPages}
              onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
              className="px-2 py-1 border border-gray-300 rounded bg-white disabled:opacity-40 hover:bg-gray-100 cursor-pointer"
            >
              Siguiente
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
