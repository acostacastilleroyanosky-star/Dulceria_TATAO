import React, { useState, useMemo, useEffect } from 'react';
import { AppData, FacturaItem, VentaVale } from '../../types';
import { formatNumber, formatDate, isActiveRecord } from '../../lib/calculations';
import { toISODate } from '../../utils/dateUtils';

interface BillingInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: AppData;
  fechaDesde: string;
  fechaHasta: string;
  clientOptions: string[];
  billedValeFacturaMap: Map<string, string>;
  onAddFactura: (
    factura: Omit<FacturaItem, 'id' | 'estadoRegistro' | 'fechaRegistro' | 'usuarioResponsable'>
  ) => { ok: boolean; message?: string };
  getNextFacturaNumber: () => string;
}

export const BillingInvoiceModal: React.FC<BillingInvoiceModalProps> = ({
  isOpen,
  onClose,
  data,
  fechaDesde,
  fechaHasta,
  clientOptions,
  billedValeFacturaMap,
  onAddFactura,
  getNextFacturaNumber,
}) => {
  const [modalCliente, setModalCliente] = useState<string>('');
  const [modalTelefono, setModalTelefono] = useState<string>('');
  const [modalCI, setModalCI] = useState<string>('');
  const [modalDireccion, setModalDireccion] = useState<string>('');
  const [modalDesde, setModalDesde] = useState<string>(fechaDesde);
  const [modalHasta, setModalHasta] = useState<string>(fechaHasta);
  const [selectedVales, setSelectedVales] = useState<string[]>([]);
  const [modalNumero, setModalNumero] = useState<string>('');
  const [modalObservaciones, setModalObservaciones] = useState<string>('');
  const [billingError, setBillingError] = useState<string>('');

  const handleSelectClient = (clientName: string) => {
    setModalCliente(clientName);
    setSelectedVales([]);
    const found = data.clientes.find((c) => c.nombre === clientName);
    if (found) {
      setModalTelefono(found.telefono || '');
      setModalCI(found.ci || '');
      setModalDireccion(found.direccion || '');
    } else {
      setModalTelefono('');
      setModalCI('');
      setModalDireccion('');
    }
  };

  useEffect(() => {
    if (isOpen) {
      const defaultClient = clientOptions[0] || 'Otros';
      handleSelectClient(defaultClient);
      setModalDesde(fechaDesde);
      setModalHasta(fechaHasta);
      setSelectedVales([]);
      setModalNumero(getNextFacturaNumber());
      setModalObservaciones('');
      setBillingError('');
    }
  }, [isOpen]);

  // Filter active vales available for the selected client in the modal date range
  const clientValesInRange = useMemo(() => {
    if (!modalCliente) return [];
    return data.ventas
      .filter((v) => isActiveRecord(v) && v.fecha >= modalDesde && v.fecha <= modalHasta)
      .filter((v) => v.cliente === modalCliente)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  }, [data.ventas, modalCliente, modalDesde, modalHasta]);

  const selectableClientVales = useMemo(
    () => clientValesInRange.filter((v) => !billedValeFacturaMap.has(v.id)),
    [clientValesInRange, billedValeFacturaMap]
  );

  const handleToggleSelectAll = () => {
    if (selectableClientVales.length === 0) return;
    if (selectedVales.length === selectableClientVales.length) {
      setSelectedVales([]);
    } else {
      setSelectedVales(selectableClientVales.map((v) => v.id));
    }
  };

  const handleToggleVale = (id: string) => {
    if (billedValeFacturaMap.has(id)) return;
    setBillingError('');
    setSelectedVales((prev) =>
      prev.includes(id) ? prev.filter((vId) => vId !== id) : [...prev, id]
    );
  };

  // Compute live summary for marked vales
  const liveSummary = useMemo(() => {
    const marked = clientValesInRange.filter((v) => selectedVales.includes(v.id));
    const totalAmount = marked.reduce((s, v) => s + v.importeTotal, 0);

    // Products consolidation
    const prodMap: Record<string, { cantidad: number; importe: number; count: number }> = {};
    marked.forEach((v) => {
      v.lineas.forEach((l) => {
        if (!prodMap[l.producto]) {
          prodMap[l.producto] = { cantidad: 0, importe: 0, count: 0 };
        }
        prodMap[l.producto].cantidad += l.cantidad;
        prodMap[l.producto].importe += l.importe;
        prodMap[l.producto].count += 1;
      });
    });

    const productosConsolidados = Object.keys(prodMap).map((pName) => {
      const p = prodMap[pName];
      const precioUnitario = p.cantidad > 0 ? p.importe / p.cantidad : 0;
      return {
        producto: pName,
        cantidad: p.cantidad,
        precioUnitario,
        importe: p.importe,
      };
    });

    return {
      markedCount: marked.length,
      totalAmount,
      markedVales: marked,
      productosConsolidados,
    };
  }, [clientValesInRange, selectedVales]);

  if (!isOpen) return null;

  const handleSaveInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalCliente || liveSummary.markedCount === 0) return;

    const valesDetalle = liveSummary.markedVales.map((v) => ({
      vale: v.vale,
      fecha: v.fecha,
      detalle: v.lineas.map((l) => `${l.producto} (${l.cantidad})`).join(', '),
      importe: v.importeTotal,
    }));

    const periodoVales = `${formatDate(modalDesde)} al ${formatDate(modalHasta)}`;
    const hasEfec = liveSummary.markedVales.some((v) => (v.formaPago || 'Efectivo') === 'Efectivo');
    const hasTrans = liveSummary.markedVales.some((v) => v.formaPago === 'Transferencia');
    const resolvedFormaPago: FacturaItem['formaPago'] =
      hasEfec && hasTrans ? 'Mixto' : hasTrans ? 'Transferencia' : 'Efectivo';

    const res = onAddFactura({
      numero: modalNumero || getNextFacturaNumber(),
      cliente: modalCliente,
      telefono: modalTelefono,
      ci: modalCI,
      direccion: modalDireccion,
      fecha: toISODate(new Date()),
      periodoVales,
      valesIncluidos: selectedVales,
      valesDetalle,
      productosConsolidados: liveSummary.productosConsolidados,
      importeTotal: liveSummary.totalAmount,
      formaPago: resolvedFormaPago,
      observaciones: modalObservaciones,
    });

    if (!res.ok) {
      setBillingError(res.message || 'No se pudo emitir la factura.');
      return;
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-lg shadow-xl max-w-xl w-full p-3 sm:p-4 space-y-3 max-h-[90vh] overflow-y-auto animate-in fade-in duration-150">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <div className="flex items-baseline gap-2">
            <h3 className="font-bold text-sm text-gray-900">Nueva Factura</h3>
            <span className="text-xs font-mono font-bold text-amber-600">
              {modalNumero || getNextFacturaNumber()}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSaveInvoice} className="space-y-3 text-xs">
          {/* Cliente y Teléfono */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="font-semibold text-gray-700 block mb-0.5">Cliente:</label>
              <select
                required
                value={modalCliente}
                onChange={(e) => handleSelectClient(e.target.value)}
                className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              >
                {clientOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-gray-700 block mb-0.5">
                Teléfono / WhatsApp:
              </label>
              <input
                type="text"
                value={modalTelefono}
                onChange={(e) => setModalTelefono(e.target.value)}
                placeholder="+53 50000000"
                className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Carné de Identidad y Dirección particular */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="font-semibold text-gray-700 block mb-0.5">
                Carné de Identidad (CI):
              </label>
              <input
                type="text"
                value={modalCI}
                onChange={(e) => setModalCI(e.target.value)}
                placeholder="Ej. 85010212345"
                className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="font-semibold text-gray-700 block mb-0.5">
                Dirección particular:
              </label>
              <input
                type="text"
                value={modalDireccion}
                onChange={(e) => setModalDireccion(e.target.value)}
                placeholder="Calle, número, entrecalles..."
                className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Intervalo de fechas para filtrar vales */}
          <div className="p-2 bg-slate-50 border border-gray-200 rounded flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-gray-700">Rango de vales:</span>
              <input
                type="date"
                value={modalDesde}
                onChange={(e) => setModalDesde(e.target.value)}
                className="w-32 h-7 px-1.5 border border-gray-300 rounded bg-white text-xs"
              />
              <span className="text-gray-400">a</span>
              <input
                type="date"
                value={modalHasta}
                onChange={(e) => setModalHasta(e.target.value)}
                className="w-32 h-7 px-1.5 border border-gray-300 rounded bg-white text-xs"
              />
            </div>
            <button
              type="button"
              onClick={handleToggleSelectAll}
              disabled={selectableClientVales.length === 0}
              className="px-2 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-45 rounded border border-indigo-200 cursor-pointer"
            >
              {selectableClientVales.length > 0 &&
              selectedVales.length === selectableClientVales.length
                ? 'Deseleccionar todos'
                : `Seleccionar disponibles (${selectableClientVales.length})`}
            </button>
          </div>

          {/* Lista de vales con checkboxes */}
          <div className="border border-gray-200 rounded-md max-h-48 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-gray-600 sticky top-0 border-b border-gray-200">
                <tr>
                  <th className="py-1.5 px-2 w-8 text-center">✓</th>
                  <th className="py-1.5 px-2 w-16">Vale</th>
                  <th className="py-1.5 px-2 w-24">Fecha</th>
                  <th className="py-1.5 px-2">Detalle de dulces</th>
                  <th className="py-1.5 px-2 text-right w-24">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {clientValesInRange.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-4 text-center text-gray-500">
                      No hay vales para este cliente en el intervalo seleccionado.
                    </td>
                  </tr>
                ) : (
                  clientValesInRange.map((v) => {
                    const alreadyBilledFac = billedValeFacturaMap.get(v.id);
                    const isChecked = selectedVales.includes(v.id);
                    return (
                      <tr
                        key={v.id}
                        onClick={() => !alreadyBilledFac && handleToggleVale(v.id)}
                        className={`transition-colors ${
                          alreadyBilledFac
                            ? 'bg-slate-100/80 text-gray-400 cursor-not-allowed'
                            : isChecked
                            ? 'bg-amber-50/70 cursor-pointer'
                            : 'hover:bg-slate-50 cursor-pointer'
                        }`}
                      >
                        <td className="py-1.5 px-2 text-center">
                          <input
                            type="checkbox"
                            disabled={!!alreadyBilledFac}
                            checked={isChecked}
                            onChange={() => {}} // handled by row click
                            className="rounded text-amber-600 focus:ring-amber-500 disabled:opacity-40 cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-2 font-mono font-bold text-gray-900">
                          <div>#{v.vale}</div>
                          {alreadyBilledFac && (
                            <span className="inline-block text-[9px] font-sans font-semibold px-1 py-0.2 rounded bg-indigo-100 text-indigo-800">
                              {alreadyBilledFac}
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-gray-700">{formatDate(v.fecha)}</td>
                        <td className="py-1.5 px-2 text-gray-600 truncate max-w-[200px]">
                          {v.lineas.map((l) => `${l.producto} (${l.cantidad})`).join(', ')}
                        </td>
                        <td className="py-1.5 px-2 text-right font-medium text-gray-900">
                          {formatNumber(v.importeTotal)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Barra de resumen en vivo */}
          <div className="flex items-center justify-between px-3 py-2 bg-slate-900 text-white rounded font-medium">
            <span>Vales marcados: {liveSummary.markedCount}</span>
            <span className="text-sm font-black text-amber-400">
              Total consolidado: {formatNumber(liveSummary.totalAmount)}
            </span>
          </div>

          {/* Observaciones */}
          <div>
            <label className="font-semibold text-gray-700 block mb-0.5">
              Observaciones / Notas:
            </label>
            <input
              type="text"
              placeholder="Instrucciones de entrega, condiciones especiales..."
              value={modalObservaciones}
              onChange={(e) => setModalObservaciones(e.target.value)}
              className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            />
          </div>

          {billingError && (
            <div className="p-2 bg-rose-50 border border-rose-300 rounded text-[11px] font-semibold text-rose-800">
              {billingError}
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
              disabled={liveSummary.markedCount === 0}
              className="px-4 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded cursor-pointer"
            >
              Emitir Factura
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
