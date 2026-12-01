import React from 'react';
import { AlmacenItem } from '../../types';
import { formatNumber, formatDate } from '../../lib/calculations';
import { FileText, Plus, Minus, RotateCcw } from 'lucide-react';

interface WarehouseKardexModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: AlmacenItem | null;
  onOpenMovement: (item: AlmacenItem, tipo: 'Entrada' | 'Salida') => void;
  onRevertMovement: (itemId: string, movId: string) => void;
}

export const WarehouseKardexModal: React.FC<WarehouseKardexModalProps> = ({
  isOpen,
  onClose,
  item,
  onOpenMovement,
  onRevertMovement,
}) => {
  if (!isOpen || !item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full p-4 space-y-3 animate-in fade-in duration-150 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <div>
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-amber-600" />
              <span>Tarjeta de Estiba — {item.producto}</span>
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Unidad: {item.unidad} | Existencia actual:{' '}
              <span className="font-black text-gray-900">
                {formatNumber(item.existencia)} {item.unidad}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Sub-actions: quick add movement right from Kardex */}
        <div className="flex items-center justify-between text-xs pt-1">
          <span className="font-semibold text-gray-700">Movimientos Históricos</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenMovement(item, 'Entrada')}
              className="px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Entrada
            </button>
            <button
              type="button"
              onClick={() => onOpenMovement(item, 'Salida')}
              className="px-2 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded flex items-center gap-1 cursor-pointer"
            >
              <Minus className="w-3 h-3" /> Salida
            </button>
          </div>
        </div>

        {/* Table of Movements */}
        <div className="border border-gray-200 rounded overflow-y-auto flex-1 min-h-[220px]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-100 border-b border-gray-200 text-gray-600 font-semibold">
              <tr>
                <th className="py-1.5 px-2.5">Fecha</th>
                <th className="py-1.5 px-2.5 text-center">Tipo</th>
                <th className="py-1.5 px-2.5 text-right">Cantidad</th>
                <th className="py-1.5 px-2.5 text-right">Saldo</th>
                <th className="py-1.5 px-2.5">Concepto</th>
                <th className="py-1.5 px-2.5">Comprobante</th>
                <th className="py-1.5 px-2.5 text-center w-16">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {!item.movimientos || item.movimientos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-gray-500 text-xs">
                    No hay movimientos registrados.
                  </td>
                </tr>
              ) : (
                item.movimientos.map((mov) => (
                  <tr key={mov.id} className="hover:bg-slate-50">
                    <td className="py-1.5 px-2.5 whitespace-nowrap text-gray-800">
                      {formatDate(mov.fecha)}
                    </td>
                    <td className="py-1.5 px-2.5 text-center">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          mov.tipo === 'Entrada'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {mov.tipo === 'Entrada' ? '+ Entrada' : '− Salida'}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-medium text-gray-900">
                      {formatNumber(mov.cantidad)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-black text-gray-900">
                      {formatNumber(mov.saldoResultante)}
                    </td>
                    <td className="py-1.5 px-2.5 text-gray-700">{mov.concepto}</td>
                    <td className="py-1.5 px-2.5 text-gray-500 font-mono text-[11px]">
                      {mov.comprobante || '—'}
                    </td>
                    <td className="py-1.5 px-2.5 text-center">
                      {mov.comprobante !== 'INICIAL' ? (
                        <button
                          type="button"
                          onClick={() => onRevertMovement(item.id, mov.id)}
                          className="p-1 text-gray-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                          title="Revertir movimiento de inventario"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-[10px] text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
