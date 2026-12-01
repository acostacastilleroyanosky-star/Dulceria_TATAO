import React, { useState } from 'react';
import { FacturaItem } from '../../types';
import { formatNumber, formatDate, isActiveRecord } from '../../lib/calculations';
import { Printer, MessageCircle, Copy, Check } from 'lucide-react';

interface BillingDetailModalProps {
  factura: FacturaItem | null;
  onClose: () => void;
}

export const BillingDetailModal: React.FC<BillingDetailModalProps> = ({ factura, onClose }) => {
  const [copiedWhatsapp, setCopiedWhatsapp] = useState<boolean>(false);

  if (!factura) return null;

  const isAnnulled = !isActiveRecord(factura);

  // Generate WhatsApp formatted text message
  const generateWhatsAppMessage = (f: FacturaItem): string => {
    let msg = `*DULCERÍA TATAO — FACTURA DE VENTA*\n`;
    msg += `*No. Factura:* ${f.numero}\n`;
    msg += `*Fecha de Emisión:* ${formatDate(f.fecha)}\n`;
    msg += `*Cliente:* ${f.cliente}\n`;
    if (f.ci) msg += `*Carné de Identidad:* ${f.ci}\n`;
    if (f.direccion) msg += `*Dirección:* ${f.direccion}\n`;
    msg += `*Período:* ${f.periodoVales}\n`;
    msg += `─────────────────────────\n`;
    msg += `*DETALLE DE VALES INCLUIDOS:*\n`;
    f.valesDetalle.forEach((v) => {
      msg += `• Vale #${v.vale} (${formatDate(v.fecha)}): ${v.detalle} → ${formatNumber(v.importe)}\n`;
    });
    msg += `─────────────────────────\n`;
    msg += `*RESUMEN CONSOLIDADO:*\n`;
    f.productosConsolidados.forEach((p) => {
      msg += `• ${p.producto}: ${p.cantidad} u. × ${formatNumber(p.precioUnitario)} = ${formatNumber(p.importe)}\n`;
    });
    msg += `─────────────────────────\n`;
    msg += `*TOTAL A PAGAR:* ${formatNumber(f.importeTotal)}\n`;
    if (f.observaciones) {
      msg += `\n_Nota: ${f.observaciones}_\n`;
    }
    msg += `\n¡Gracias por su preferencia! 🍰`;
    return msg;
  };

  const handleOpenWhatsApp = (f: FacturaItem) => {
    const rawPhone = f.telefono.replace(/[^0-9]/g, '');
    const text = encodeURIComponent(generateWhatsAppMessage(f));
    const url = rawPhone ? `https://wa.me/${rawPhone}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyMessage = (f: FacturaItem) => {
    const text = generateWhatsAppMessage(f);
    navigator.clipboard.writeText(text);
    setCopiedWhatsapp(true);
    setTimeout(() => setCopiedWhatsapp(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs">
      <div className="bg-white rounded-lg shadow-2xl max-w-2xl w-full p-4 sm:p-6 space-y-4 max-h-[95vh] overflow-y-auto animate-in zoom-in-95 duration-150">
        {/* Action Bar (Top) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-3 print:hidden">
          <span className="font-bold text-xs text-gray-500">
            DOCUMENTO DE FACTURA {isAnnulled ? '(ANULADA)' : ''}
          </span>
          <div className="flex items-center gap-2">
            {!isAnnulled && (
              <>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir / PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyMessage(factura)}
                  className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedWhatsapp ? (
                    <Check className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copiedWhatsapp ? '¡Copiado!' : 'Copiar mensaje'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenWhatsApp(factura)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-gray-400 hover:text-gray-700 rounded cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Print Document Content */}
        <div
          id="factura-print-area"
          className="p-4 sm:p-6 bg-white border border-gray-200 rounded-lg space-y-5 text-gray-900"
        >
          {isAnnulled && (
            <div className="p-2.5 bg-rose-50 border border-rose-300 rounded text-center text-xs text-rose-800">
              <strong className="uppercase tracking-wider block">DOCUMENTO ANULADO</strong>
              <span>
                {factura.anuladoPor ? `Anulada por ${factura.anuladoPor}` : 'Factura anulada'}
                {factura.motivoAnulacion ? ` — ${factura.motivoAnulacion}` : ''}
              </span>
            </div>
          )}

          {/* Membrete "Dulcería TATAO" con eslogan */}
          <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex items-center justify-center w-8 h-8 rounded-md bg-amber-500 text-slate-950 font-black text-sm tracking-tighter">
                  DT
                </span>
                <h2 className="text-xl font-black tracking-tight text-slate-900">
                  Dulcería TATAO
                </h2>
              </div>
              <p className="text-xs text-slate-500 italic mt-0.5">
                El sabor tradicional de la mejor repostería artesanal
              </p>
            </div>
            <div className="text-right">
              <div className="text-sm font-mono font-black text-slate-900">{factura.numero}</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Fecha de emisión: {formatDate(factura.fecha)}
              </div>
              {factura.formaPago && factura.formaPago !== 'No aplica' && (
                <div className="text-[11px] font-semibold text-slate-700 mt-0.5">
                  Forma de pago: {factura.formaPago}
                </div>
              )}
            </div>
          </div>

          {/* Datos del cliente (Nombre, Carné de Identidad, Dirección particular, Teléfono) */}
          <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded border border-slate-200">
            <div>
              <span className="text-gray-500 block text-[10px] uppercase font-semibold">
                Cliente
              </span>
              <span className="font-bold text-gray-900 text-sm">{factura.cliente}</span>
              {factura.ci && (
                <div className="text-gray-700 mt-1">
                  <span className="text-gray-500 font-medium">CI:</span> {factura.ci}
                </div>
              )}
            </div>
            <div className="text-right sm:text-left">
              <span className="text-gray-500 block text-[10px] uppercase font-semibold">
                Contacto & Entrega
              </span>
              <div className="text-gray-700">
                <span className="text-gray-500 font-medium">Tel:</span>{' '}
                {factura.telefono || 'No especificado'}
              </div>
              {factura.direccion && (
                <div className="text-gray-700 mt-1">
                  <span className="text-gray-500 font-medium">Dirección:</span>{' '}
                  {factura.direccion}
                </div>
              )}
            </div>
          </div>

          {/* Tabla de vales incluidos (número, fecha, productos, importe individual) */}
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Vales Incluidos ({factura.valesDetalle.length})
            </h4>
            <table className="w-full text-left text-xs border border-gray-200">
              <thead className="bg-slate-100 text-gray-700 font-semibold border-b border-gray-200">
                <tr>
                  <th className="py-1.5 px-2 w-16">Vale</th>
                  <th className="py-1.5 px-2 w-24">Fecha</th>
                  <th className="py-1.5 px-2">Productos Despachados</th>
                  <th className="py-1.5 px-2 text-right w-28">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {factura.valesDetalle.map((v, i) => (
                  <tr key={i}>
                    <td className="py-1.5 px-2 font-mono font-bold text-gray-900">#{v.vale}</td>
                    <td className="py-1.5 px-2 text-gray-700">{formatDate(v.fecha)}</td>
                    <td className="py-1.5 px-2 text-gray-600">{v.detalle}</td>
                    <td className="py-1.5 px-2 text-right font-medium text-gray-900">
                      {formatNumber(v.importe)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tabla consolidada de productos (cantidad total por producto, precio unitario, importe) */}
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              Resumen Consolidado de Productos
            </h4>
            <table className="w-full text-left text-xs border border-gray-200">
              <thead className="bg-slate-100 text-gray-700 font-semibold border-b border-gray-200">
                <tr>
                  <th className="py-1.5 px-2">Producto</th>
                  <th className="py-1.5 px-2 text-right w-24">Cantidad Total</th>
                  <th className="py-1.5 px-2 text-right w-28">Precio Unitario</th>
                  <th className="py-1.5 px-2 text-right w-28">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {factura.productosConsolidados.map((p, i) => (
                  <tr key={i}>
                    <td className="py-1.5 px-2 font-medium text-gray-900">{p.producto}</td>
                    <td className="py-1.5 px-2 text-right text-gray-700">{p.cantidad}</td>
                    <td className="py-1.5 px-2 text-right text-gray-700">
                      {formatNumber(p.precioUnitario)}
                    </td>
                    <td className="py-1.5 px-2 text-right font-medium text-gray-900">
                      {formatNumber(p.importe)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Observaciones y Total General */}
          <div className="flex flex-col sm:flex-row items-start justify-between gap-4 pt-2">
            <div className="text-xs text-gray-600 max-w-sm">
              {factura.observaciones && (
                <div className="p-2 bg-amber-50 border border-amber-200 rounded">
                  <span className="font-semibold block text-amber-900">Observaciones:</span>
                  <span>{factura.observaciones}</span>
                </div>
              )}
            </div>

            <div className="w-full sm:w-64 bg-slate-900 text-white p-3 rounded text-right space-y-1">
              <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 block">
                Total General
              </span>
              <span className="text-xl font-black text-amber-400 block">
                {formatNumber(factura.importeTotal)}
              </span>
            </div>
          </div>

          {/* Espacio para firma de recibido conforme */}
          <div className="pt-8 border-t border-gray-200 grid grid-cols-2 gap-8 text-center text-xs">
            <div className="space-y-1">
              <div className="border-b border-gray-400 w-44 mx-auto h-8"></div>
              <span className="text-gray-600 font-medium">Entregado por (TATAO)</span>
            </div>
            <div className="space-y-1">
              <div className="border-b border-gray-400 w-44 mx-auto h-8"></div>
              <span className="text-gray-600 font-medium">Recibido Conforme</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
