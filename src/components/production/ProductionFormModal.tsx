import React from 'react';
import { Trash2 } from 'lucide-react';
import { formatNumber } from '../../lib/calculations';

export interface ProductionDynamicRow {
  producto: string;
  cantidad: string;
  merma: string;
}

export interface ComputedProductionRow extends ProductionDynamicRow {
  precioVigente: number;
  importe: number;
  isValid: boolean;
}

interface ProductionFormModalProps {
  isOpen: boolean;
  editingId: string | null;
  fecha: string;
  productOptions: string[];
  computedRows: ComputedProductionRow[];
  costoTotal: number;
  onFechaChange: (value: string) => void;
  onRowChange: (index: number, field: keyof ProductionDynamicRow, value: string) => void;
  onRemoveRow: (index: number) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export const ProductionFormModal: React.FC<ProductionFormModalProps> = ({
  isOpen,
  editingId,
  fecha,
  productOptions,
  computedRows,
  costoTotal,
  onFechaChange,
  onRowChange,
  onRemoveRow,
  onSubmit,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-3 sm:p-4 space-y-2.5 animate-in fade-in duration-150 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <h3 className="font-bold text-sm text-gray-900">
            {editingId ? 'Editar Lote de Producción' : 'Registrar Lote de Producción'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-sm"
          >
            ✕
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          {/* Header: Fecha */}
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-gray-700">Fecha:</label>
            <input
              type="date"
              required
              value={fecha}
              onChange={(e) => onFechaChange(e.target.value)}
              className="w-36 h-8 px-2 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            />
          </div>

          {/* Dynamic Rows */}
          <div className="border border-gray-200 rounded-md overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-gray-200 text-gray-600">
                <tr>
                  <th className="py-1.5 px-2">Producto</th>
                  <th className="py-1.5 px-2 text-center w-16">Cantidad</th>
                  <th className="py-1.5 px-2 text-center w-16">Merma</th>
                  <th className="py-1.5 px-2 text-right w-24">Importe</th>
                  <th className="py-1.5 px-1 w-8 text-center"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {computedRows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/50">
                    <td className="py-1 px-2">
                      <select
                        value={r.producto}
                        onChange={(e) => onRowChange(i, 'producto', e.target.value)}
                        className="w-full h-7 px-1.5 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
                      >
                        {Array.from(
                          new Set(
                            r.producto && !productOptions.includes(r.producto)
                              ? [r.producto, ...productOptions]
                              : productOptions
                          )
                        ).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1 px-2">
                      <input
                        type="number"
                        min="0"
                        max="999"
                        placeholder="0"
                        value={r.cantidad}
                        onChange={(e) => onRowChange(i, 'cantidad', e.target.value)}
                        className="w-14 h-7 text-center mx-auto block px-1 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
                      />
                    </td>
                    <td className="py-1 px-2">
                      <input
                        type="number"
                        min="0"
                        max="999"
                        placeholder="0"
                        value={r.merma}
                        onChange={(e) => onRowChange(i, 'merma', e.target.value)}
                        className="w-14 h-7 text-center mx-auto block px-1 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
                      />
                    </td>
                    <td className="py-1 px-2 text-right font-medium text-gray-800">
                      {formatNumber(r.importe)}
                    </td>
                    <td className="py-1 px-1 text-center">
                      <button
                        type="button"
                        onClick={() => onRemoveRow(i)}
                        className="p-1 text-gray-400 hover:text-rose-600 rounded"
                        title="Eliminar fila"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Bottom summary: SOLO "Costo Total" */}
          <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border border-gray-200 rounded font-bold text-xs text-gray-900">
            <span>Costo Total:</span>
            <span className="text-sm font-black text-gray-900">
              {formatNumber(costoTotal)}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded transition-colors"
            >
              Guardar Lote
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
