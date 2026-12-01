import React, { useState, useEffect } from 'react';
import { AlmacenItem } from '../../types';
import { formatNumber } from '../../lib/calculations';
import { toISODate } from '../../utils/dateUtils';
import { AlertTriangle } from 'lucide-react';

interface WarehouseMovementModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: AlmacenItem | null;
  tipo: 'Entrada' | 'Salida';
  currentUserRole?: string | null;
  onConfirm: (
    cant: number,
    concepto: string,
    comprobante: string,
    fecha: string,
    options: { allowExcessAdjustment?: boolean; justificacion?: string }
  ) => { ok: boolean; message?: string };
}

export const WarehouseMovementModal: React.FC<WarehouseMovementModalProps> = ({
  isOpen,
  onClose,
  item,
  tipo,
  currentUserRole,
  onConfirm,
}) => {
  const [movSubtipo, setMovSubtipo] = useState<string>('Compra');
  const [movCantidad, setMovCantidad] = useState<string>('');
  const [movConcepto, setMovConcepto] = useState<string>('');
  const [movComprobante, setMovComprobante] = useState<string>('');
  const [movFecha, setMovFecha] = useState<string>(toISODate(new Date()));
  const [movAllowExcess, setMovAllowExcess] = useState<boolean>(false);
  const [movJustificacion, setMovJustificacion] = useState<string>('');
  const [movError, setMovError] = useState<string>('');

  useEffect(() => {
    if (!isOpen || !item) return;
    setMovSubtipo(tipo === 'Entrada' ? 'Compra' : 'Consumo producción');
    setMovCantidad('');
    setMovConcepto(tipo === 'Entrada' ? 'Compra de materia prima' : 'Consumo en producción');
    setMovComprobante('');
    setMovFecha(toISODate(new Date()));
    setMovAllowExcess(false);
    setMovJustificacion('');
    setMovError('');
  }, [isOpen, item, tipo]);

  if (!isOpen || !item) return null;

  const parsedMovCant = parseFloat(movCantidad);
  const exceedsStock =
    tipo === 'Salida' && !isNaN(parsedMovCant) && parsedMovCant > item.existencia + 1e-9;
  const canAuthorizeExcess =
    !currentUserRole || currentUserRole === 'Administrador' || currentUserRole === 'Operador';

  const subtypeOptions =
    tipo === 'Entrada'
      ? [
          { id: 'Compra', label: 'Compra', defaultConcepto: 'Compra de materia prima' },
          { id: 'Ajuste (+)', label: 'Ajuste (+)', defaultConcepto: 'Ajuste positivo de inventario' },
          { id: 'Devolución', label: 'Devolución', defaultConcepto: 'Devolución a almacén' },
        ]
      : [
          {
            id: 'Consumo producción',
            label: 'Consumo producción',
            defaultConcepto: 'Consumo en producción',
          },
          { id: 'Merma', label: 'Merma', defaultConcepto: 'Merma o deterioro de material' },
          { id: 'Ajuste (-)', label: 'Ajuste (-)', defaultConcepto: 'Ajuste negativo de inventario' },
        ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isNaN(parsedMovCant) || parsedMovCant <= 0) {
      setMovError('Ingresa una cantidad mayor que cero.');
      return;
    }

    const res = onConfirm(
      parsedMovCant,
      movConcepto.trim() || (tipo === 'Entrada' ? 'Entrada' : 'Salida'),
      movComprobante.trim(),
      movFecha,
      {
        allowExcessAdjustment: movAllowExcess,
        justificacion: movJustificacion.trim() || undefined,
      }
    );

    if (!res.ok) {
      setMovError(res.message || 'No se pudo registrar el movimiento de almacén.');
      return;
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-lg shadow-xl max-w-sm w-full p-4 space-y-3 animate-in fade-in duration-150 max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <h3 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
            <span className={tipo === 'Entrada' ? 'text-emerald-700' : 'text-rose-700'}>
              {tipo === 'Entrada' ? '+ Entrada' : '− Salida'}
            </span>
            <span>de {item.producto}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="p-2 bg-slate-50 border border-gray-200 rounded text-gray-600 flex justify-between">
            <span>Existencia actual:</span>
            <span className="font-black text-gray-900">
              {formatNumber(item.existencia)} {item.unidad}
            </span>
          </div>

          <div>
            <label className="font-semibold text-gray-700 block mb-1">Tipo de operación:</label>
            <div className="flex flex-wrap gap-1.5">
              {subtypeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setMovSubtipo(opt.id);
                    setMovConcepto(opt.defaultConcepto);
                    setMovError('');
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                    movSubtipo === opt.id
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="font-semibold text-gray-700 block mb-1">
              Cantidad ({item.unidad}):
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              required
              autoFocus
              value={movCantidad}
              onChange={(e) => {
                setMovCantidad(e.target.value);
                setMovError('');
              }}
              placeholder="0.00"
              className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            />
          </div>

          {exceedsStock && (
            <div className="p-2.5 bg-rose-50 border border-rose-300 rounded space-y-2 text-[11px] text-rose-900">
              <div className="flex items-start gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">La salida supera la existencia actual</span>
                  <span>
                    Disponible: {formatNumber(item.existencia)} {item.unidad}. No se permiten
                    existencias negativas sin autorización y justificación.
                  </span>
                </div>
              </div>

              {canAuthorizeExcess ? (
                <>
                  <label className="flex items-start gap-1.5 cursor-pointer font-semibold text-rose-950 pt-1">
                    <input
                      type="checkbox"
                      checked={movAllowExcess}
                      onChange={(e) => {
                        setMovAllowExcess(e.target.checked);
                        setMovError('');
                      }}
                      className="mt-0.5 rounded border-rose-400 text-rose-600 focus:ring-rose-500"
                    />
                    <span>
                      Autorizar regularización de faltante para completar salida (deja saldo en 0)
                    </span>
                  </label>
                  {movAllowExcess && (
                    <div>
                      <label className="font-semibold block mb-1 text-rose-950">
                        Justificación obligatoria:
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={movJustificacion}
                        onChange={(e) => {
                          setMovJustificacion(e.target.value);
                          setMovError('');
                        }}
                        placeholder="Explique el motivo del faltante o ajuste..."
                        className="w-full p-1.5 text-xs border border-rose-300 rounded bg-white text-gray-900 focus:ring-1 focus:ring-rose-500"
                      />
                    </div>
                  )}
                </>
              ) : (
                <p className="text-[10px] font-semibold text-rose-800">
                  Solo Administrador u Operador puede autorizar regularizaciones de faltante.
                </p>
              )}
            </div>
          )}

          <div>
            <label className="font-semibold text-gray-700 block mb-1">Fecha:</label>
            <input
              type="date"
              required
              value={movFecha}
              onChange={(e) => setMovFecha(e.target.value)}
              className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="font-semibold text-gray-700 block mb-1">Concepto:</label>
            <input
              type="text"
              required
              value={movConcepto}
              onChange={(e) => setMovConcepto(e.target.value)}
              placeholder="Motivo del movimiento..."
              className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="font-semibold text-gray-700 block mb-1">
              Comprobante / No. Factura (Opcional):
            </label>
            <input
              type="text"
              value={movComprobante}
              onChange={(e) => setMovComprobante(e.target.value)}
              placeholder="Ej. FAC-1204, VALE-22..."
              className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            />
          </div>

          {movError && (
            <div className="p-2 bg-rose-100 border border-rose-300 rounded text-[11px] font-semibold text-rose-900">
              {movError}
            </div>
          )}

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
              disabled={
                exceedsStock &&
                (!canAuthorizeExcess || !movAllowExcess || !movJustificacion.trim())
              }
              className={`px-4 py-1.5 font-semibold text-white rounded transition-colors disabled:opacity-45 cursor-pointer ${
                tipo === 'Entrada'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              Confirmar {tipo}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
