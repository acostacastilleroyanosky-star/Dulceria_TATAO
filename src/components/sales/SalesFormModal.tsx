import React, { useState, useMemo, useEffect } from 'react';
import { VentaVale, Producto, LineaVenta } from '../../types';
import { formatNumber, getPrecioVigente } from '../../lib/calculations';
import { toISODate } from '../../utils/dateUtils';
import { Plus, Trash2, Edit2 } from 'lucide-react';

interface DynamicSaleRow {
  producto: string;
  cantidad: string;
  precio?: string;
  priceEditable?: boolean;
}

interface SalesFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingSale: VentaVale | null;
  productos: Producto[];
  clientOptions: string[];
  getNextValeNumber: () => string;
  onAddVenta: (venta: Omit<VentaVale, 'id' | 'vale'>) => void;
  onUpdateVenta: (id: string, venta: Partial<VentaVale>) => void;
}

export const SalesFormModal: React.FC<SalesFormModalProps> = ({
  isOpen,
  onClose,
  editingSale,
  productos,
  clientOptions,
  getNextValeNumber,
  onAddVenta,
  onUpdateVenta,
}) => {
  const [fecha, setFecha] = useState<string>(toISODate(new Date()));
  const [cliente, setCliente] = useState<string>('');
  const [formaPago, setFormaPago] = useState<'Efectivo' | 'Transferencia'>('Efectivo');
  const [nota, setNota] = useState<string>('');
  const [rows, setRows] = useState<DynamicSaleRow[]>([]);

  const activeSellableProducts = useMemo(() => {
    return productos.filter((p) => p.activo !== false && p.nombre !== 'Masas');
  }, [productos]);

  const productOptions = useMemo(() => {
    return activeSellableProducts.map((p) => p.nombre);
  }, [activeSellableProducts]);

  const buildActiveSaleRows = (targetDate: string): DynamicSaleRow[] => {
    if (activeSellableProducts.length === 0) {
      return [{ producto: '', cantidad: '', precio: '', priceEditable: false }];
    }
    return activeSellableProducts.map((p) => ({
      producto: p.nombre,
      cantidad: '',
      precio: String(getPrecioVigente(p, targetDate)),
      priceEditable: false,
    }));
  };

  useEffect(() => {
    if (!isOpen) return;

    if (editingSale) {
      setFecha(editingSale.fecha);
      setCliente(editingSale.cliente);
      setFormaPago(editingSale.formaPago || 'Efectivo');
      setNota(editingSale.nota || '');
      setRows(
        editingSale.lineas.map((l) => ({
          producto: l.producto,
          cantidad: String(l.cantidad),
          precio: String(l.precioUnitario ?? (l.cantidad > 0 ? l.importe / l.cantidad : 0)),
          priceEditable: false,
        }))
      );
    } else {
      const today = toISODate(new Date());
      setFecha(today);
      setCliente('');
      setFormaPago('Efectivo');
      setNota('');
      setRows(buildActiveSaleRows(today));
    }
  }, [isOpen, editingSale]);

  const modalCalculations = useMemo(() => {
    let importeTotal = 0;
    const computedRows = rows.map((r) => {
      const prodObj = productos.find((p) => p.nombre === r.producto);
      const precioVigente = prodObj ? getPrecioVigente(prodObj, fecha) : 0;
      const unitPrice =
        r.precio !== undefined && r.precio.trim() !== ''
          ? parseFloat(r.precio)
          : precioVigente;
      const cantNum = parseInt(r.cantidad, 10);
      const isValid = !isNaN(cantNum) && cantNum > 0 && !isNaN(unitPrice) && unitPrice >= 0;
      const importe = isValid ? cantNum * unitPrice : 0;
      if (isValid) importeTotal += importe;
      return {
        ...r,
        unitPrice: isNaN(unitPrice) ? 0 : unitPrice,
        precioVigente,
        importe,
        isValid,
      };
    });
    return { computedRows, importeTotal };
  }, [rows, productos, fecha]);

  const isPriceEditingActive = useMemo(() => {
    return rows.some((r) => r.priceEditable);
  }, [rows]);

  if (!isOpen) return null;

  const handleRowChange = (index: number, field: keyof DynamicSaleRow, value: string) => {
    setRows((prev) => {
      const next = prev.map((r, i) => (i === index ? { ...r, [field]: value } : r));

      if (field === 'producto') {
        const prodObj = productos.find((p) => p.nombre === value);
        if (prodObj) {
          next[index].precio = String(getPrecioVigente(prodObj, fecha));
        }
      }

      return next;
    });
  };

  const handleEnablePriceEdit = (index: number) => {
    setRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, priceEditable: true } : r))
    );
  };

  const handleAddRow = () => {
    setRows((prev) => {
      const defaultProd = productOptions[0] || '';
      const prodObj = productos.find((p) => p.nombre === defaultProd);
      const defaultPrice = prodObj ? String(getPrecioVigente(prodObj, fecha)) : '';
      return [...prev, { producto: defaultProd, cantidad: '', precio: defaultPrice, priceEditable: false }];
    });
  };

  const handleRemoveRow = (index: number) => {
    setRows((prev) => {
      if (prev.length <= 1) {
        const defaultProd = productOptions[0] || '';
        const prodObj = productos.find((p) => p.nombre === defaultProd);
        const defaultPrice = prodObj ? String(getPrecioVigente(prodObj, fecha)) : '';
        return [{ producto: defaultProd, cantidad: '', precio: defaultPrice }];
      }
      const next = prev.filter((_, i) => i !== index);
      const allFilled = next.every((r) => r.cantidad.trim() !== '');
      if (allFilled) {
        const defaultProd = productOptions[0] || '';
        const prodObj = productos.find((p) => p.nombre === defaultProd);
        const defaultPrice = prodObj ? String(getPrecioVigente(prodObj, fecha)) : '';
        next.push({ producto: defaultProd, cantidad: '', precio: defaultPrice });
      }
      return next;
    });
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fecha || !cliente || cliente === 'Seleccionar cliente') return;

    const validRows = modalCalculations.computedRows.filter((r) => r.isValid);
    if (validRows.length === 0) return;

    const lineas: LineaVenta[] = validRows.map((r) => ({
      producto: r.producto,
      cantidad: parseInt(r.cantidad, 10),
      precioUnitario: r.unitPrice,
      importe: r.importe,
    }));

    const cleanCliente = cliente === 'Mostrador / Público general' ? 'Otros' : cliente;
    const cleanNota = nota.trim() || undefined;

    if (editingSale) {
      onUpdateVenta(editingSale.id, {
        fecha,
        cliente: cleanCliente,
        lineas,
        importeTotal: modalCalculations.importeTotal,
        formaPago,
        nota: cleanNota,
      });
      onClose();
      return;
    }

    onAddVenta({
      fecha,
      cliente: cleanCliente,
      lineas,
      importeTotal: modalCalculations.importeTotal,
      formaPago,
      nota: cleanNota,
    });

    // Mantener el modal abierto en Nueva Venta para el próximo registro con campos vacíos
    const today = toISODate(new Date());
    setFecha(today);
    setCliente('');
    setFormaPago('Efectivo');
    setNota('');
    setRows(buildActiveSaleRows(today));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-lg shadow-xl max-w-xl w-full p-3 sm:p-4 space-y-2.5 animate-in fade-in duration-150 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <div className="flex items-baseline gap-2">
            <h3 className="font-bold text-sm text-gray-900">
              {editingSale ? 'Editar Venta' : 'Nueva Venta'}
            </h3>
            {!editingSale && (
              <span className="text-xs font-mono font-bold text-amber-600">
                Vale sugerido: #{getNextValeNumber()}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSaveModal} className="space-y-3">
          {/* Header: Fecha y Cliente */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-gray-700 w-12">Fecha:</label>
              <input
                type="date"
                required
                value={fecha}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setFecha(nextDate);
                  if (!editingSale) {
                    setRows((prev) =>
                      prev.map((r) => {
                        if (r.priceEditable) return r;
                        const prodObj = productos.find((p) => p.nombre === r.producto);
                        return prodObj
                          ? { ...r, precio: String(getPrecioVigente(prodObj, nextDate)) }
                          : r;
                      })
                    );
                  }
                }}
                className="flex-1 h-8 px-2 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-gray-700 w-12">Cliente:</label>
              <select
                required
                value={cliente}
                onChange={(e) => setCliente(e.target.value)}
                className="flex-1 h-8 px-2 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              >
                <option value="" disabled>
                  Seleccionar cliente
                </option>
                {clientOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Forma de Pago */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-gray-200 rounded text-xs">
            <span className="font-semibold text-gray-700">Forma de pago:</span>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-gray-800">
                <input
                  type="radio"
                  name="formaPagoModal"
                  value="Efectivo"
                  checked={formaPago === 'Efectivo'}
                  onChange={() => setFormaPago('Efectivo')}
                  className="text-amber-600 focus:ring-amber-500"
                />
                <span>Efectivo</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-medium text-gray-800">
                <input
                  type="radio"
                  name="formaPagoModal"
                  value="Transferencia"
                  checked={formaPago === 'Transferencia'}
                  onChange={() => setFormaPago('Transferencia')}
                  className="text-amber-600 focus:ring-amber-500"
                />
                <span>Transferencia</span>
              </label>
            </div>
          </div>

          {/* Dynamic Rows */}
          <div className="border border-gray-200 rounded-md overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-gray-200 text-gray-600">
                <tr>
                  <th className="py-1.5 px-2">Producto</th>
                  <th className="py-1.5 px-2 text-center w-16">Cantidad</th>
                  <th className="py-1.5 px-2 text-right w-24">Precio</th>
                  <th className="py-1.5 px-1 w-8 text-center"></th>
                  <th className="py-1.5 px-2 text-right w-24">Importe</th>
                  <th className="py-1.5 px-1 w-8 text-center"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {modalCalculations.computedRows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/50">
                    <td className="py-1 px-2">
                      <select
                        value={r.producto}
                        onChange={(e) => handleRowChange(i, 'producto', e.target.value)}
                        className="w-full h-7 px-1.5 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
                      >
                        {Array.from(
                          new Set(
                            r.producto &&
                              r.producto !== 'Masas' &&
                              !productOptions.includes(r.producto)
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
                        onChange={(e) => handleRowChange(i, 'cantidad', e.target.value)}
                        className="w-14 h-7 text-center mx-auto block px-1 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
                      />
                    </td>
                    <td className="py-1 px-2">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        disabled={!r.priceEditable}
                        placeholder={String(r.precioVigente)}
                        value={r.precio !== undefined ? r.precio : String(r.precioVigente)}
                        onChange={(e) => handleRowChange(i, 'precio', e.target.value)}
                        className={`w-20 h-7 text-right ml-auto block px-1.5 text-xs border rounded font-medium ${
                          r.priceEditable
                            ? 'border-amber-400 bg-white text-gray-900 focus:ring-1 focus:ring-amber-500'
                            : 'border-gray-200 bg-gray-100 text-gray-600 cursor-not-allowed'
                        }`}
                        title={
                          r.priceEditable
                            ? 'Precio unitario editable'
                            : 'Precio bloqueado (use el icono de editar para modificar)'
                        }
                      />
                    </td>
                    <td className="py-1 px-1 text-center">
                      <button
                        type="button"
                        onClick={() => handleEnablePriceEdit(i)}
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          r.priceEditable
                            ? 'text-amber-600 bg-amber-50'
                            : 'text-gray-400 hover:text-amber-600 hover:bg-amber-50/50'
                        }`}
                        title="Editar precio unitario"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                    <td className="py-1 px-2 text-right font-medium text-gray-800">
                      {formatNumber(r.importe)}
                    </td>
                    <td className="py-1 px-1 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(i)}
                        className="p-1 text-gray-400 hover:text-rose-600 rounded cursor-pointer"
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
          <button
            type="button"
            onClick={handleAddRow}
            className="w-full py-1.5 mt-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Añadir Producto
          </button>

          {/* Bottom summary */}
          <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border border-gray-200 rounded font-bold text-xs text-gray-900">
            <span>Importe total:</span>
            <span className="text-sm font-black text-gray-900">
              {formatNumber(modalCalculations.importeTotal)}
            </span>
          </div>

          {(isPriceEditingActive || nota.trim() !== '') && (
            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700 block">Nota:</label>
              <textarea
                rows={2}
                placeholder="Explique el motivo del cambio de precio para futura referencia y auditoría..."
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                className="w-full p-2 text-xs border border-amber-300 rounded bg-amber-50/30 text-gray-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!cliente}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded transition-colors cursor-pointer"
            >
              Guardar Venta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
