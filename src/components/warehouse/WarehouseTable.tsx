import React from 'react';
import { AlmacenItem } from '../../types';
import { formatNumber } from '../../lib/calculations';
import { getItemPresentacionFactor } from './warehouseUtils';
import { Plus, Minus, FileText, Edit2, Trash2, AlertTriangle } from 'lucide-react';

interface WarehouseTableProps {
  items: AlmacenItem[];
  onOpenAdd: () => void;
  onOpenEdit: (item: AlmacenItem) => void;
  onOpenMovement: (item: AlmacenItem, tipo: 'Entrada' | 'Salida') => void;
  onOpenKardex: (item: AlmacenItem) => void;
  onDelete: (id: string) => void;
}

export const WarehouseTable: React.FC<WarehouseTableProps> = ({
  items,
  onOpenAdd,
  onOpenEdit,
  onOpenMovement,
  onOpenKardex,
  onDelete,
}) => {
  return (
    <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
      <div className="overflow-auto max-h-[calc(100dvh-11.5rem)]">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 z-20 bg-slate-50">
            <tr className="bg-slate-50 text-gray-600 font-semibold">
              <th className="py-2 px-3 sticky top-0 z-20 bg-slate-50 shadow-[inset_0_-1px_0_0_#e5e7eb]">
                Producto / Marca
              </th>
              <th className="py-2 px-3 sticky top-0 z-20 bg-slate-50 shadow-[inset_0_-1px_0_0_#e5e7eb]">
                Presentación
              </th>
              <th className="py-2 px-3 text-right w-24 sticky top-0 z-20 bg-slate-50 shadow-[inset_0_-1px_0_0_#e5e7eb]">
                Cantidad
              </th>
              <th className="py-2 px-3 text-right w-32 sticky top-0 z-20 bg-slate-50 shadow-[inset_0_-1px_0_0_#e5e7eb]">
                Cantidad Total
              </th>
              <th className="py-2 px-3 text-right w-28 sticky top-0 z-20 bg-slate-50 shadow-[inset_0_-1px_0_0_#e5e7eb]">
                Precio
              </th>
              <th className="py-2 px-3 text-right w-28 sticky top-0 z-20 bg-slate-50 shadow-[inset_0_-1px_0_0_#e5e7eb]">
                Importe
              </th>
              <th className="py-2 px-3 text-center w-52 sticky top-0 z-20 bg-slate-50 shadow-[inset_0_-1px_0_0_#e5e7eb]">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-gray-500">
                  <p className="text-xs">No hay materias primas registradas en el almacén.</p>
                  <button
                    type="button"
                    onClick={onOpenAdd}
                    className="mt-2 text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Registrar primera materia prima
                  </button>
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const itemPrecio = Number(item.precio) || 0;
                const factor = getItemPresentacionFactor(item);
                const existencia = Number(item.existencia) || 0;
                const cantPresentaciones = existencia / factor;
                const itemImporte = cantPresentaciones * itemPrecio;
                const isAgotado = existencia <= 0;
                const stockMinimo = Number(item.stockMinimo) || 0;
                const isBajoMinimo = !isAgotado && stockMinimo > 0 && existencia <= stockMinimo;

                return (
                  <tr
                    key={item.id}
                    className={`transition-colors ${
                      isAgotado
                        ? 'bg-rose-50/90 hover:bg-rose-100/75'
                        : isBajoMinimo
                        ? 'bg-amber-50/60 hover:bg-amber-100/60'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2 px-3 relative z-10">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`font-semibold ${
                            isAgotado ? 'text-rose-950' : 'text-gray-900'
                          }`}
                        >
                          {item.producto}
                        </span>
                        {item.marca && (
                          <span
                            className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                              isAgotado
                                ? 'bg-rose-100/80 text-rose-800 border-rose-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            {item.marca}
                          </span>
                        )}
                        {isAgotado && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700">
                            · Agotado
                          </span>
                        )}
                        {isBajoMinimo && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                            <AlertTriangle className="w-3 h-3 text-amber-700" />
                            Bajo mínimo (Mín: {formatNumber(stockMinimo)} {item.unidad})
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-gray-700 relative z-10">
                      {item.presentacion ? (
                        <span className={isAgotado ? 'text-rose-900/90' : ''}>
                          {item.presentacion}
                        </span>
                      ) : (
                        <span className={isAgotado ? 'text-rose-700/80' : 'text-gray-500'}>
                          {item.unidad}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-medium relative">
                      {isAgotado && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none select-none absolute inset-y-0 left-1/2 -translate-x-1/2 flex items-center justify-center text-sm sm:text-base font-black uppercase tracking-[0.5em] text-rose-500/20 -rotate-3 whitespace-nowrap z-0"
                        >
                          AGOTADO
                        </span>
                      )}
                      <span
                        className={`relative z-10 ${
                          isAgotado ? 'text-rose-700 font-bold' : 'text-gray-800'
                        }`}
                      >
                        {formatNumber(cantPresentaciones)}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap relative z-10">
                      <span
                        className={`font-black text-sm font-mono ${
                          isAgotado ? 'text-rose-700' : 'text-gray-900'
                        }`}
                      >
                        {formatNumber(existencia)}
                      </span>
                      <span
                        className={`text-[11px] ml-1 font-medium ${
                          isAgotado ? 'text-rose-600' : 'text-gray-600'
                        }`}
                      >
                        {item.unidad}
                      </span>
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono relative z-10 ${
                        isAgotado ? 'text-rose-900/80' : 'text-gray-700'
                      }`}
                    >
                      {formatNumber(itemPrecio)}
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-bold font-mono relative z-10 ${
                        isAgotado ? 'text-rose-700' : 'text-emerald-800'
                      }`}
                    >
                      {formatNumber(itemImporte)}
                    </td>
                    <td className="py-2 px-3 text-center relative z-10">
                      <div className="flex items-center justify-center gap-1 flex-wrap">
                        {/* Botón + Entrada */}
                        <button
                          type="button"
                          onClick={() => onOpenMovement(item, 'Entrada')}
                          className="px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded flex items-center gap-1 transition-colors cursor-pointer"
                          title="Registrar entrada de stock"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Entrada</span>
                        </button>

                        {/* Botón − Salida */}
                        <button
                          type="button"
                          onClick={() => onOpenMovement(item, 'Salida')}
                          className="px-2 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded flex items-center gap-1 transition-colors cursor-pointer"
                          title="Registrar salida de stock"
                        >
                          <Minus className="w-3 h-3" />
                          <span>Salida</span>
                        </button>

                        {/* Tarjeta de Estiba (Kardex) */}
                        <button
                          type="button"
                          onClick={() => onOpenKardex(item)}
                          className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors cursor-pointer"
                          title="Ver Tarjeta de Estiba (Kardex)"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>

                        {/* Editar */}
                        <button
                          type="button"
                          onClick={() => onOpenEdit(item)}
                          className="p-1 text-gray-500 hover:text-amber-600 rounded transition-colors cursor-pointer"
                          title="Editar materia prima"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        {/* Eliminar */}
                        <button
                          type="button"
                          onClick={() => onDelete(item.id)}
                          className="p-1 text-gray-500 hover:text-rose-600 rounded transition-colors cursor-pointer"
                          title="Eliminar materia prima"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
