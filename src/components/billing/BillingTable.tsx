import React from 'react';
import { FacturaItem } from '../../types';
import { formatNumber, formatDate, isActiveRecord } from '../../lib/calculations';
import { Eye, Printer, MessageCircle, Trash2, FileText, Plus } from 'lucide-react';

interface BillingTableProps {
  facturas: FacturaItem[];
  paginatedFacturas: FacturaItem[];
  currentPage: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onOpenNewInvoice: () => void;
  onViewFactura: (item: FacturaItem) => void;
  onPrintFactura: (item: FacturaItem) => void;
  onWhatsAppFactura: (item: FacturaItem) => void;
  onDeleteFactura: (id: string) => void;
}

export const BillingTable: React.FC<BillingTableProps> = ({
  facturas,
  paginatedFacturas,
  currentPage,
  pageSize,
  totalPages,
  onPageChange,
  onOpenNewInvoice,
  onViewFactura,
  onPrintFactura,
  onWhatsAppFactura,
  onDeleteFactura,
}) => {
  return (
    <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
              <th className="py-2 px-3 w-12 text-center">No.</th>
              <th className="py-2 px-3 w-28">No. Factura</th>
              <th className="py-2 px-3">Cliente</th>
              <th className="py-2 px-3 w-28">Fecha</th>
              <th className="py-2 px-3">Período / Vales</th>
              <th className="py-2 px-3 text-right w-32">Importe Total</th>
              <th className="py-2 px-3 text-center w-36">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {facturas.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-gray-500">
                  <FileText className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-xs">No hay facturas emitidas en este período.</p>
                  <button
                    type="button"
                    onClick={onOpenNewInvoice}
                    className="mt-2 text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Crear primera factura
                  </button>
                </td>
              </tr>
            ) : (
              paginatedFacturas.map((item, index) => {
                const consecutive = (currentPage - 1) * pageSize + index + 1;
                const isAnnulled = !isActiveRecord(item);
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
                          {item.numero}
                        </span>
                        {item.formaPago && item.formaPago !== 'No aplica' && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-sans font-semibold bg-slate-100 text-slate-700">
                            {item.formaPago}
                          </span>
                        )}
                        {isAnnulled && (
                          <span className="px-1.5 py-0.2 rounded text-[10px] font-sans font-bold bg-rose-100 text-rose-800">
                            Anulada
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 font-medium text-gray-900">{item.cliente}</td>
                    <td className="py-2 px-3 text-gray-700">{formatDate(item.fecha)}</td>
                    <td className="py-2 px-3 text-gray-600 text-[11px]">
                      <div>{item.periodoVales}</div>
                      <div className="text-gray-400">
                        {item.valesDetalle.length} vale(s) incluidos
                      </div>
                      {isAnnulled && (item.anuladoPor || item.motivoAnulacion) && (
                        <div className="text-[10px] text-rose-700">
                          Anulada{item.anuladoPor ? ` por ${item.anuladoPor}` : ''}
                          {item.motivoAnulacion ? `: ${item.motivoAnulacion}` : ''}
                        </div>
                      )}
                      {!isAnnulled && item.usuarioResponsable && (
                        <div className="text-[10px] text-gray-400">
                          Reg: {item.usuarioResponsable}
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
                    <td className="py-2 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => onViewFactura(item)}
                          className="p-1 text-gray-500 hover:text-amber-600 rounded transition-colors cursor-pointer"
                          title="Ver documento"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {!isAnnulled && (
                          <>
                            <button
                              type="button"
                              onClick={() => onPrintFactura(item)}
                              className="p-1 text-gray-500 hover:text-indigo-600 rounded transition-colors cursor-pointer"
                              title="Imprimir / PDF"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onWhatsAppFactura(item)}
                              className="p-1 text-gray-500 hover:text-emerald-600 rounded transition-colors cursor-pointer"
                              title="Enviar por WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteFactura(item.id)}
                              className="p-1 text-gray-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                              title="Anular factura"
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
            Total: {facturas.length} facturas (Página {currentPage} de {totalPages})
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
