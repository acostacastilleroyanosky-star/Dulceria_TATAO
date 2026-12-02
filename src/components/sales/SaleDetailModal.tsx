import React from 'react';
import { VentaVale, Producto } from '../../types';
import {
  formatNumber,
  formatDate,
  getPrecioVigente,
  isActiveRecord,
  getUserDisplayName,
  formatAuditTimestamp,
} from '../../lib/calculations';

interface SaleDetailModalProps {
  venta: VentaVale | null;
  productos: Producto[];
  facturaNum?: string;
  onClose: () => void;
}

export const SaleDetailModal: React.FC<SaleDetailModalProps> = ({
  venta,
  productos,
  facturaNum,
  onClose,
}) => {
  if (!venta) return null;

  const isAnnulled = !isActiveRecord(venta);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-4 space-y-3 animate-in fade-in duration-150 max-h-[92vh] overflow-y-auto text-xs">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-bold text-sm text-gray-900">
              Detalle de Venta — Vale #{venta.vale}
            </h3>
            {isAnnulled && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                Anulado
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

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 border border-gray-200 rounded p-2.5">
          <div>
            <span className="text-[10px] text-gray-500 block">Fecha</span>
            <span className="font-semibold text-gray-900">{formatDate(venta.fecha)}</span>
          </div>
          <div>
            <span className="text-[10px] text-gray-500 block">Cliente</span>
            <span className="font-semibold text-gray-900">{venta.cliente}</span>
          </div>
          <div>
            <span className="text-[10px] text-gray-500 block">Forma de pago</span>
            <span className="font-semibold text-gray-900">{venta.formaPago || 'Efectivo'}</span>
          </div>
          <div>
            <span className="text-[10px] text-gray-500 block">Facturación</span>
            <span className={`font-semibold ${facturaNum ? 'text-indigo-800' : 'text-gray-600'}`}>
              {facturaNum ? `Facturado (${facturaNum})` : 'Sin facturar'}
            </span>
          </div>
        </div>

        <div className="border border-gray-200 rounded overflow-hidden">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-gray-200 text-gray-600">
              <tr>
                <th className="py-1.5 px-2.5">Producto</th>
                <th className="py-1.5 px-2.5 text-right">Cantidad</th>
                <th className="py-1.5 px-2.5 text-right">Precio Aplicado</th>
                <th className="py-1.5 px-2.5 text-right">Catálogo Fecha</th>
                <th className="py-1.5 px-2.5 text-right">Importe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {venta.lineas.map((l, idx) => {
                const prodObj = productos.find((p) => p.nombre === l.producto);
                const catalogPrice = prodObj ? getPrecioVigente(prodObj, venta.fecha) : null;
                const appliedPrice =
                  l.precioUnitario ?? (l.cantidad > 0 ? l.importe / l.cantidad : 0);
                const priceDiffers =
                  catalogPrice !== null && Math.abs(appliedPrice - catalogPrice) > 0.01;
                return (
                  <tr key={idx}>
                    <td className="py-1.5 px-2.5 font-medium text-gray-900">{l.producto}</td>
                    <td className="py-1.5 px-2.5 text-right font-mono">{l.cantidad}</td>
                    <td
                      className={`py-1.5 px-2.5 text-right font-mono font-semibold ${
                        priceDiffers ? 'text-amber-800' : 'text-gray-900'
                      }`}
                    >
                      {formatNumber(appliedPrice)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono text-gray-500">
                      {catalogPrice !== null ? formatNumber(catalogPrice) : '—'}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono font-bold text-gray-900">
                      {formatNumber(l.importe)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between px-3 py-2 bg-slate-900 text-white rounded font-bold">
          <span>Importe Total del Vale:</span>
          <span className="text-sm font-black text-amber-400 font-mono">
            {formatNumber(venta.importeTotal)}
          </span>
        </div>

        {venta.nota && (
          <div className="p-2 bg-amber-50 border border-amber-200 rounded text-amber-900">
            <span className="font-bold block text-[11px]">Nota de operación:</span>
            <span>{venta.nota}</span>
          </div>
        )}

        <div className="p-2.5 bg-slate-50 border border-gray-200 rounded space-y-1 text-[11px] text-gray-600">
          <div>
            <span className="font-semibold text-gray-800">Registrado por:</span>{' '}
            {getUserDisplayName(venta.usuarioResponsable)} (
            {formatAuditTimestamp(venta.fechaRegistro, venta.fecha)})
          </div>
          {venta.modificadoPor && (
            <div>
              <span className="font-semibold text-gray-800">Última modificación:</span>{' '}
              {getUserDisplayName(venta.modificadoPor)} (
              {formatAuditTimestamp(venta.fechaModificacion)})
            </div>
          )}
          {isAnnulled && (
            <div className="text-rose-700 font-medium">
              Anulado por {getUserDisplayName(venta.anuladoPor)} (
              {formatAuditTimestamp(venta.fechaAnulacion)})
              {venta.motivoAnulacion ? ` — Motivo: ${venta.motivoAnulacion}` : ''}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
