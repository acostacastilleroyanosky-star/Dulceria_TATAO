import React, { useState, useEffect } from 'react';
import { CategoriaGasto, FormaPago, GastoItem } from '../../types';
import { toISODate } from '../../utils/dateUtils';
import { CATEGORIAS_LIST, DisplayGastoRow } from './expensesTypes';

interface ExpenseFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingExpense: DisplayGastoRow | null;
  onAddGasto: (gasto: Omit<GastoItem, 'id'>) => void;
  onUpdateGasto: (id: string, gasto: Partial<GastoItem>) => void;
}

export const ExpenseFormModal: React.FC<ExpenseFormModalProps> = ({
  isOpen,
  onClose,
  editingExpense,
  onAddGasto,
  onUpdateGasto,
}) => {
  const [fecha, setFecha] = useState<string>(toISODate(new Date()));
  const [categoria, setCategoria] = useState<CategoriaGasto>('Materias Primas');
  const [concepto, setConcepto] = useState<string>('');
  const [importe, setImporte] = useState<string>('');
  const [formaPago, setFormaPago] = useState<FormaPago>('Efectivo');
  const [referenciaDocumental, setReferenciaDocumental] = useState<string>('');

  // Materias Primas specific fields
  const [mpProducto, setMpProducto] = useState<string>('');
  const [mpCantidad, setMpCantidad] = useState<string>('');
  const [mpUnidad, setMpUnidad] = useState<string>('saco');

  useEffect(() => {
    if (!isOpen) return;

    if (editingExpense) {
      setFecha(editingExpense.fecha);
      setCategoria(editingExpense.categoria);
      setConcepto(editingExpense.concepto);

      const mpMatch = editingExpense.concepto.match(/^(.+?)\s*\(([\d.,]+)\s*([^)]+)\)$/);
      if (mpMatch) {
        setMpProducto(mpMatch[1].trim());
        setMpCantidad(mpMatch[2].trim());
        setMpUnidad(mpMatch[3].trim());
      } else {
        setMpProducto(editingExpense.concepto);
        setMpCantidad('');
        setMpUnidad('saco');
      }

      setImporte(String(editingExpense.importe));
      setFormaPago(editingExpense.formaPago);
      setReferenciaDocumental(editingExpense.referenciaDocumental || '');
    } else {
      setFecha(toISODate(new Date()));
      setCategoria('Materias Primas');
      setConcepto('');
      setMpProducto('');
      setMpCantidad('');
      setMpUnidad('saco');
      setImporte('');
      setFormaPago('Efectivo');
      setReferenciaDocumental('');
    }
  }, [isOpen, editingExpense]);

  if (!isOpen) return null;

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    const impNum = parseFloat(importe);

    let finalConcepto = concepto.trim();
    if (categoria === 'Materias Primas') {
      const prod = mpProducto.trim() || concepto.trim();
      if (!prod) return;
      if (mpCantidad.trim()) {
        finalConcepto = `${prod} (${mpCantidad.trim()} ${mpUnidad.trim()})`;
      } else {
        finalConcepto = prod;
      }
    } else {
      if (!finalConcepto) return;
    }

    if (!fecha || !finalConcepto || isNaN(impNum) || impNum <= 0) return;
    const cleanRef = referenciaDocumental.trim() || undefined;

    if (editingExpense) {
      onUpdateGasto(editingExpense.keyId, {
        fecha,
        categoria,
        concepto: finalConcepto,
        importe: impNum,
        formaPago,
        referenciaDocumental: cleanRef,
      });
    } else {
      onAddGasto({
        fecha,
        categoria,
        concepto: finalConcepto,
        importe: impNum,
        formaPago,
        referenciaDocumental: cleanRef,
      });
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-lg shadow-xl max-w-sm w-full p-3 sm:p-4 space-y-2.5 animate-in fade-in duration-150">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <h3 className="font-bold text-sm text-gray-900">
            {editingExpense ? 'Editar Gasto' : 'Nuevo Gasto'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSaveModal} className="space-y-2.5 text-xs">
          <div>
            <label className="font-semibold text-gray-700 block mb-0.5">Fecha:</label>
            <input
              type="date"
              required
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="font-semibold text-gray-700 block mb-0.5">Categoría:</label>
            <select
              value={categoria}
              onChange={(e) => setCategoria(e.target.value as CategoriaGasto)}
              className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            >
              {CATEGORIAS_LIST.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          {categoria === 'Materias Primas' ? (
            <div className="space-y-2 p-2 bg-purple-50/50 border border-purple-200 rounded">
              <div>
                <label className="font-semibold text-gray-700 block mb-0.5">
                  Producto / Materia Prima:
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Harina, Azúcar, Manteca, Levadura..."
                  value={mpProducto}
                  onChange={(e) => setMpProducto(e.target.value)}
                  className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500 bg-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-gray-700 block mb-0.5">
                    Cantidad comprada:
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    placeholder="Ej. 2, 5, 25..."
                    value={mpCantidad}
                    onChange={(e) => setMpCantidad(e.target.value)}
                    className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500 bg-white"
                  />
                </div>
                <div>
                  <label className="font-semibold text-gray-700 block mb-0.5">
                    Unidad de medida:
                  </label>
                  <select
                    value={mpUnidad}
                    onChange={(e) => setMpUnidad(e.target.value)}
                    className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500 bg-white"
                  >
                    <option value="saco">saco</option>
                    <option value="unidad">unidad</option>
                    <option value="kg">kg</option>
                    <option value="barra">barra</option>
                    <option value="lb">lb</option>
                    <option value="pomo">pomo</option>
                    <option value="caja">caja</option>
                    <option value="paquete">paquete</option>
                    <option value="litro">litro</option>
                  </select>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label className="font-semibold text-gray-700 block mb-0.5">
                Concepto:
                {categoria === 'Materiales' && (
                  <span className="text-[10px] text-gray-400 font-normal ml-1">
                    (Identificar claramente el material/insumo)
                  </span>
                )}
              </label>
              <input
                type="text"
                required
                placeholder={
                  categoria === 'Materiales'
                    ? 'Ej. Lámpara, Estropajo, Balanza...'
                    : 'Descripción del gasto...'
                }
                value={concepto}
                onChange={(e) => setConcepto(e.target.value)}
                className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              />
            </div>
          )}

          <div>
            <label className="font-semibold text-gray-700 block mb-0.5">Importe:</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="0.00"
              value={importe}
              onChange={(e) => setImporte(e.target.value)}
              className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="font-semibold text-gray-700 block mb-0.5">Forma de Pago:</label>
            <select
              value={formaPago}
              onChange={(e) => setFormaPago(e.target.value as FormaPago)}
              className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            >
              <option value="Efectivo">Efectivo</option>
              <option value="Banco/Transferencia">Banco/Transferencia</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-gray-700 block mb-0.5">
              Referencia documental (opcional):
            </label>
            <input
              type="text"
              placeholder="Ej. Recibo #12, Factura proveedor..."
              value={referenciaDocumental}
              onChange={(e) => setReferenciaDocumental(e.target.value)}
              className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded cursor-pointer"
            >
              Guardar Gasto
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
