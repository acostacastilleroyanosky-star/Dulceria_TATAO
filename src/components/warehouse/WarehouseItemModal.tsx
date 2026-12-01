import React, { useState, useMemo, useEffect } from 'react';
import { AlmacenItem } from '../../types';
import { formatNumber } from '../../lib/calculations';
import { toISODate } from '../../utils/dateUtils';
import { parsePresentacion, getItemPresentacionFactor } from './warehouseUtils';

interface WarehouseItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  item?: AlmacenItem | null;
  onSaveNew: (data: Omit<AlmacenItem, 'id' | 'codigo' | 'movimientos'>) => void;
  onSaveEdit: (id: string, patch: Partial<AlmacenItem>) => void;
}

export const WarehouseItemModal: React.FC<WarehouseItemModalProps> = ({
  isOpen,
  onClose,
  item,
  onSaveNew,
  onSaveEdit,
}) => {
  const isEditing = Boolean(item);

  const [producto, setProducto] = useState<string>('');
  const [marca, setMarca] = useState<string>('');
  const [presentacion, setPresentacion] = useState<string>('');
  const [unidad, setUnidad] = useState<string>('u');
  const [cantidad, setCantidad] = useState<string>('');
  const [precio, setPrecio] = useState<string>('');
  const [stockMinimo, setStockMinimo] = useState<string>('');
  const [fechaEntrada, setFechaEntrada] = useState<string>(toISODate(new Date()));

  useEffect(() => {
    if (!isOpen) return;

    if (item) {
      const factor = getItemPresentacionFactor(item);
      const cant = (Number(item.existencia) || 0) / factor;
      setProducto(item.producto);
      setMarca(item.marca || '');
      setPresentacion(item.presentacion || '');
      setUnidad(item.unidad || 'u');
      setCantidad(String(Number(cant.toFixed(4))));
      setPrecio(String(item.precio ?? 0));
      setStockMinimo(
        item.stockMinimo !== undefined && item.stockMinimo !== null ? String(item.stockMinimo) : ''
      );
      setFechaEntrada(item.fechaConteo || toISODate(new Date()));
    } else {
      setProducto('');
      setMarca('');
      setPresentacion('');
      setUnidad('u');
      setCantidad('');
      setPrecio('');
      setStockMinimo('');
      setFechaEntrada(toISODate(new Date()));
    }
  }, [isOpen, item]);

  const parsedPresentacion = useMemo(() => {
    return parsePresentacion(presentacion);
  }, [presentacion]);

  const factorResuelto = useMemo(() => {
    if (presentacion.trim() && parsedPresentacion.hasParsedFactorAndUnit) {
      return parsedPresentacion.factor;
    }
    if (item && presentacion.trim() === (item.presentacion || '').trim()) {
      return getItemPresentacionFactor(item);
    }
    return 1;
  }, [item, presentacion, parsedPresentacion]);

  const unidadResuelta = useMemo(() => {
    if (presentacion.trim() && parsedPresentacion.hasParsedFactorAndUnit) {
      return parsedPresentacion.unidad;
    }
    return unidad.trim() || item?.unidad || 'u';
  }, [item, presentacion, parsedPresentacion, unidad]);

  const cantidadTotalCalculada = useMemo(() => {
    const cant = parseFloat(cantidad);
    if (isNaN(cant) || cant < 0) return 0;
    return cant * factorResuelto;
  }, [cantidad, factorResuelto]);

  const importeCalculado = useMemo(() => {
    const cant = parseFloat(cantidad);
    const price = parseFloat(precio);
    if (isNaN(cant) || isNaN(price) || cant < 0 || price < 0) return 0;
    return cant * price;
  }, [cantidad, precio]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!producto.trim() || !presentacion.trim()) return;

    const cant = parseFloat(cantidad);
    const price = parseFloat(precio);
    if (isNaN(cant) || cant < 0 || isNaN(price) || price < 0) return;

    const parsedMin = parseFloat(stockMinimo);
    const resolvedStockMin =
      stockMinimo.trim() !== '' && !isNaN(parsedMin) && parsedMin >= 0 ? parsedMin : undefined;

    const existenciaTotal = cant * factorResuelto;
    const resolvedFecha = fechaEntrada || item?.fechaConteo || toISODate(new Date());

    if (item) {
      onSaveEdit(item.id, {
        producto: producto.trim(),
        marca: marca.trim() || undefined,
        presentacion: presentacion.trim() || undefined,
        unidad: unidadResuelta,
        contenidoTotal: factorResuelto,
        existencia: existenciaTotal,
        precio: price,
        stockMinimo: resolvedStockMin,
        fechaConteo: resolvedFecha,
        movimientos: (item.movimientos || []).map((m) =>
          m.comprobante === 'INICIAL' ? { ...m, fecha: resolvedFecha } : m
        ),
      });
    } else {
      onSaveNew({
        producto: producto.trim(),
        marca: marca.trim() || undefined,
        presentacion: presentacion.trim(),
        unidad: unidadResuelta,
        contenidoTotal: factorResuelto,
        existencia: existenciaTotal,
        precio: price,
        stockMinimo: resolvedStockMin,
        fechaConteo: resolvedFecha,
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-3.5 space-y-2.5 animate-in fade-in duration-150 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-gray-100 pb-1.5">
          <h3 className="font-bold text-sm text-gray-900">
            {isEditing ? 'Editar Producto en Almacén' : 'Insertar Producto en Almacén'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-2 text-xs">
          <div className="flex flex-wrap sm:flex-nowrap gap-2">
            <div className="w-[126px] shrink-0">
              <label className="font-semibold text-gray-700 text-[11px] block mb-0.5">
                Fecha Entrada <span className="text-rose-500">*</span>:
              </label>
              <input
                type="date"
                required
                value={fechaEntrada}
                onChange={(e) => setFechaEntrada(e.target.value)}
                className="w-full h-7 px-1.5 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div className="flex-1 min-w-[140px]">
              <label className="font-semibold text-gray-700 text-[11px] block mb-0.5">
                Materia Prima / Producto <span className="text-rose-500">*</span>:
              </label>
              <input
                type="text"
                required
                autoFocus
                placeholder="Ej. Harina, Azúcar..."
                value={producto}
                onChange={(e) => setProducto(e.target.value)}
                className="w-full h-7 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div className="w-full sm:w-28 shrink-0">
              <label className="font-semibold text-gray-700 text-[11px] block mb-0.5">
                Marca (Opc.):
              </label>
              <input
                type="text"
                placeholder="Ej. Bonoli"
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                className="w-full h-7 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-12 sm:col-span-7">
              <label className="font-semibold text-gray-700 text-[11px] block mb-0.5">
                Presentación <span className="text-rose-500">*</span>:
              </label>
              <input
                type="text"
                required
                placeholder="Ej. Sacos de 25 kg, Pomo 500 ml"
                value={presentacion}
                onChange={(e) => setPresentacion(e.target.value)}
                className="w-full h-7 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div className="col-span-12 sm:col-span-5">
              <label className="font-semibold text-gray-700 text-[11px] block mb-0.5">
                Cantidad Total (Calc.):
              </label>
              <div
                title={
                  presentacion.trim() && parsedPresentacion.hasParsedFactorAndUnit
                    ? `${cantidad || '0'} × ${formatNumber(factorResuelto)} ${unidadResuelta}`
                    : undefined
                }
                className="w-full h-7 px-2 border border-amber-200 rounded bg-amber-50 flex items-center justify-end gap-1 font-black text-amber-950 font-mono truncate"
              >
                <span>{formatNumber(cantidadTotalCalculada)}</span>
                {presentacion.trim() && (
                  <span className="text-[11px] font-semibold text-amber-800">{unidadResuelta}</span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-2">
            <div className="col-span-3">
              <label className="font-semibold text-gray-700 text-[11px] block mb-0.5">
                Cantidad <span className="text-rose-500">*</span>:
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                placeholder="5"
                value={cantidad}
                onChange={(e) => setCantidad(e.target.value)}
                className="w-full h-7 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500 font-mono text-right"
              />
            </div>
            <div className="col-span-4">
              <label className="font-semibold text-gray-700 text-[11px] block mb-0.5">
                Precio <span className="text-rose-500">*</span>:
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                placeholder="0.00"
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
                className="w-full h-7 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500 font-mono text-right"
              />
            </div>
            <div className="col-span-5">
              <label className="font-semibold text-gray-700 text-[11px] block mb-0.5">
                Importe (Calc.):
              </label>
              <div className="w-full h-7 px-2 border border-emerald-200 rounded bg-emerald-50 flex items-center justify-end font-black text-emerald-800 font-mono truncate">
                {formatNumber(importeCalculado)}
              </div>
            </div>
          </div>

          <div>
            <label className="font-semibold text-gray-700 text-[11px] block mb-0.5">
              Existencia mínima de alerta ({unidadResuelta || 'u'}, Opc.):
            </label>
            <input
              type="number"
              step="any"
              min="0"
              placeholder="Ej. 10 (dejar vacío si no aplica)"
              value={stockMinimo}
              onChange={(e) => setStockMinimo(e.target.value)}
              className="w-full h-7 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500 font-mono"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={`px-3.5 py-1 font-semibold text-white rounded transition-colors cursor-pointer ${
                isEditing
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isEditing ? 'Guardar Cambios' : 'Insertar Producto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
