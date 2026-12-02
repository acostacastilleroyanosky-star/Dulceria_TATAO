import React from 'react';
import { VentaVale } from '../../types';
import {
  formatNumber,
  formatDate,
  isActiveRecord,
  getUserDisplayName,
  formatAuditTimestamp,
} from '../../lib/calculations';
import { Plus, Trash2, Edit2, Eye } from 'lucide-react';

interface SalesTableProps {
  totalFilteredCount: number;
  paginatedItems: VentaVale[];
  currentPage: number;
  pageSize: number;
  totalPages: number;
  billedFacturaByValeId: Map<string, string>;
  onPageChange: (page: number) => void;
  onOpenNew: () => void;
  onViewVenta: (venta: VentaVale) => void;
  onOpenEdit: (venta: VentaVale) => void;
  onDeleteVenta: (id: string) => void;
}

export const SalesTable: React.FC<SalesTableProps> = ({
  totalFilteredCount,
  paginatedItems,
  currentPage,
  pageSize,
  totalPages,
  billedFacturaByValeId,
  onPageChange,
  onOpenNew,
  onViewVenta,
  onOpenEdit,
  onDeleteVenta,
}) => {
  return (
    <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
              <th className="py-2 px-3 w-12 text-center">No.</th>
              <th className="py-2 px-3 w-24">No. de Vale</th>
              <th className="py-2 px-3 w-28">Fecha</th>
              <th className="py-2 px-3 w-32">Cliente</th>
              <th className="py-2 px-3">Detalle (productos)</th>
              <th className="py-2 px-3 text-right w-32">Importe Total</th>
              <th className="py-2 px-3 w-36">Usuario / Registro</th>
              <th className="py-2 px-3 text-center w-24">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {paginatedItems.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-gray-500">
                  <p className="text-xs">No hay ventas registradas en el intervalo seleccionado.</p>
                  <button
                    type="button"
                    onClick={onOpenNew}
                    className="mt-2 text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Registrar primera venta
                  </button>
                </td>
              </tr>
            ) : (
              paginatedItems.map((item, index) => {
                const consecutive = (currentPage - 1) * pageSize + index + 1;
                const isAnnulled = !isActiveRecord(item);
                const detalleStr = item.lineas
                  .map((l) => `${l.producto} (${l.cantidad})`)
                  .join(', ');

                return (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      isAnnulled ? 'bg-rose-50/40 text-gray-500' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2 px-3 text-center text-gray-400 font-mono text-[11px]">
                      {consecutive}
                    </td>
                    <td className="py-2 px-3 font-bold text-gray-900 font-mono">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={isAnnulled ? 'line-through text-rose-700' : ''}>
                          #{item.vale}
                        </span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-sans font-semibold ${
                            item.formaPago === 'Transferencia'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {item.formaPago === 'Transferencia' ? 'Transf.' : 'Efec.'}
                        </span>
                        {billedFacturaByValeId.has(item.id) && (
                          <span
                            title={`Incluido en Factura ${billedFacturaByValeId.get(item.id)}`}
                            className="px-1.5 py-0.2 rounded text-[10px] font-sans font-semibold bg-indigo-100 text-indigo-800"
                          >
                            {billedFacturaByValeId.get(item.id)}
                          </span>
                        )}
                        {isAnnulled && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-sans font-bold bg-rose-100 text-rose-800">
                            Anulado
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-gray-800">{formatDate(item.fecha)}</td>
                    <td className="py-2 px-3 font-medium text-gray-900">{item.cliente}</td>
                    <td className="py-2 px-3 text-gray-600 max-w-xs">
                      <div
                        className={`truncate ${isAnnulled ? 'line-through' : ''}`}
                        title={detalleStr}
                      >
                        {detalleStr}
                      </div>
                      {item.nota && (
                        <div
                          className="text-[10px] text-amber-700 italic truncate"
                          title={`Nota: ${item.nota}`}
                        >
                          Nota: {item.nota}
                        </div>
                      )}
                      {isAnnulled && (item.anuladoPor || item.motivoAnulacion) && (
                        <div className="text-[10px] text-rose-700 truncate">
                          Anulado{item.anuladoPor ? ` por ${getUserDisplayName(item.anuladoPor)}` : ''}
                          {item.motivoAnulacion ? `: ${item.motivoAnulacion}` : ''}
                        </div>
                      )}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-bold ${
                        isAnnulled ? 'line-through text-rose-700' : 'text-gray-900'
                      }`}
                    >
                      {formatNumber(item.importeTotal)}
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
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => onViewVenta(item)}
                          className="p-1 text-gray-500 hover:text-indigo-700 rounded transition-colors cursor-pointer"
                          title="Ver detalle de venta"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {isAnnulled ? (
                          <span className="text-[10px] font-semibold text-rose-700 italic">
                            Anulado
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenEdit(item)}
                              className="p-1 text-gray-500 hover:text-amber-600 rounded transition-colors cursor-pointer"
                              title="Editar vale"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteVenta(item.id)}
                              className="p-1 text-gray-500 hover:text-rose-600 rounded transition-colors cursor-pointer"
                              title="Anular vale"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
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
            Total: {totalFilteredCount} vales (Página {currentPage} de {totalPages})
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
