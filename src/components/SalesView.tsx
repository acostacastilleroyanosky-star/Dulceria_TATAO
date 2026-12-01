import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { formatNumber, formatDate, getPrecioVigente, isActiveRecord, getUserDisplayName, formatAuditTimestamp } from '../lib/calculations';
import { QuickDatePreset, toISODate } from '../utils/dateUtils';
import { VentaVale, LineaVenta } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { Plus, Trash2, Edit2, Eye } from 'lucide-react';
import { useEscToClose } from '../hooks/useEscToClose';

interface DynamicSaleRow {
  producto: string;
  cantidad: string;
  precio?: string;
  priceEditable?: boolean;
}

export const SalesView: React.FC = () => {
  const {
    data,
    fechaDesde,
    fechaHasta,
    setDateRange,
    applyQuickPreset,
    addVenta,
    updateVenta,
    deleteVenta,
    getNextValeNumber,
  } = useApp();

  // Filters state
  const [clienteFiltro, setClienteFiltro] = useState<string>('Todos');
  const [searchVale, setSearchVale] = useState<string>('');
  const [showAnulados, setShowAnulados] = useState<boolean>(false);

  // Pagination (20 rows per page)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 20;

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fecha, setFecha] = useState<string>(toISODate(new Date()));
  const [cliente, setCliente] = useState<string>('');
  const [formaPago, setFormaPago] = useState<'Efectivo' | 'Transferencia'>('Efectivo');
  const [nota, setNota] = useState<string>('');
  const [rows, setRows] = useState<DynamicSaleRow[]>([
    { producto: '', cantidad: '', priceEditable: false },
    { producto: '', cantidad: '', priceEditable: false },
  ]);

  // Delete confirmation & detail inspection
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [viewingVenta, setViewingVenta] = useState<VentaVale | null>(null);

  useEscToClose(() => {
    if (viewingVenta) setViewingVenta(null);
    else if (isModalOpen) setIsModalOpen(false);
  });

  const billedFacturaByValeId = useMemo(() => {
    const map = new Map<string, string>();
    (data.facturas || [])
      .filter(isActiveRecord)
      .forEach((f) => {
        (f.valesIncluidos || []).forEach((vId) => {
          if (!map.has(vId)) map.set(vId, f.numero);
        });
      });
    return map;
  }, [data.facturas]);

  const activeSellableProducts = useMemo(() => {
    return data.productos.filter((p) => p.activo !== false && p.nombre !== 'Masas');
  }, [data.productos]);

  const productOptions = useMemo(() => {
    return activeSellableProducts.map((p) => p.nombre);
  }, [activeSellableProducts]);

  const clientOptions = useMemo(() => {
    const list = Array.from(new Set(data.clientes.map((c) => c.nombre)));
    if (!list.includes('Otros')) list.push('Otros');
    return list.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  }, [data.clientes]);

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

  // Filtered and sorted sales:
  // "Orden: fecha descendente y dentro del día, vale descendente. Paginación 50 filas."
  const filteredVentas = useMemo(() => {
    return data.ventas
      .filter((v) => (showAnulados ? true : isActiveRecord(v)))
      .filter((v) => v.fecha >= fechaDesde && v.fecha <= fechaHasta)
      .filter((v) => (clienteFiltro === 'Todos' ? true : v.cliente === clienteFiltro))
      .filter((v) => {
        if (!searchVale.trim()) return true;
        return v.vale.toLowerCase().includes(searchVale.trim().toLowerCase());
      })
      .sort((a, b) => {
        // Date descending
        const dateComp = b.fecha.localeCompare(a.fecha);
        if (dateComp !== 0) return dateComp;

        // Vale descending within the day (parse leading integers if possible)
        const intA = parseInt(a.vale, 10);
        const intB = parseInt(b.vale, 10);
        if (!isNaN(intA) && !isNaN(intB)) {
          return intB - intA;
        }
        return b.vale.localeCompare(a.vale);
      });
  }, [data.ventas, showAnulados, fechaDesde, fechaHasta, clienteFiltro, searchVale]);

  const totalPages = Math.ceil(filteredVentas.length / pageSize) || 1;
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredVentas.slice(start, start + pageSize);
  }, [filteredVentas, currentPage, pageSize]);

  // Open modal for new sale
  const handleOpenNew = () => {
    setEditingId(null);
    const today = toISODate(new Date());
    setFecha(today);
    setCliente(''); // Default: "Seleccionar cliente"
    setFormaPago('Efectivo'); // Default always Efectivo
    setNota('');
    setRows(buildActiveSaleRows(today));
    setIsModalOpen(true);
  };

  // Open modal to edit sale
  const handleOpenEdit = (v: VentaVale) => {
    setEditingId(v.id);
    setFecha(v.fecha);
    setCliente(v.cliente);
    setFormaPago(v.formaPago || 'Efectivo');
    setNota(v.nota || '');
    setRows(
      v.lineas.map((l) => ({
        producto: l.producto,
        cantidad: String(l.cantidad),
        precio: String(l.precioUnitario ?? (l.cantidad > 0 ? l.importe / l.cantidad : 0)),
        priceEditable: false,
      }))
    );
    setIsModalOpen(true);
  };

  // Dynamic rows behavior
  const handleRowChange = (index: number, field: keyof DynamicSaleRow, value: string) => {
    setRows((prev) => {
      const next = prev.map((r, i) => (i === index ? { ...r, [field]: value } : r));

      // Auto-update price when product changes
      if (field === 'producto') {
        const prodObj = data.productos.find((p) => p.nombre === value);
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
      const prodObj = data.productos.find((p) => p.nombre === defaultProd);
      const defaultPrice = prodObj ? String(getPrecioVigente(prodObj, fecha)) : '';
      return [...prev, { producto: defaultProd, cantidad: '', precio: defaultPrice, priceEditable: false }];
    });
  };

  const handleRemoveRow = (index: number) => {
    setRows((prev) => {
      if (prev.length <= 1) {
        const defaultProd = productOptions[0] || '';
        const prodObj = data.productos.find((p) => p.nombre === defaultProd);
        const defaultPrice = prodObj ? String(getPrecioVigente(prodObj, fecha)) : '';
        return [{ producto: defaultProd, cantidad: '', precio: defaultPrice }];
      }
      const next = prev.filter((_, i) => i !== index);
      const allFilled = next.every((r) => r.cantidad.trim() !== '');
      if (allFilled) {
        const defaultProd = productOptions[0] || '';
        const prodObj = data.productos.find((p) => p.nombre === defaultProd);
        const defaultPrice = prodObj ? String(getPrecioVigente(prodObj, fecha)) : '';
        next.push({ producto: defaultProd, cantidad: '', precio: defaultPrice });
      }
      return next;
    });
  };

  // Modal computed rows and Importe total
  const modalCalculations = useMemo(() => {
    let importeTotal = 0;
    const computedRows = rows.map((r) => {
      const prodObj = data.productos.find((p) => p.nombre === r.producto);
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
  }, [rows, data.productos, fecha]);

  const isPriceEditingActive = useMemo(() => {
    return rows.some((r) => r.priceEditable);
  }, [rows]);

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

    if (editingId) {
      updateVenta(editingId, {
        fecha,
        cliente: cleanCliente,
        lineas,
        importeTotal: modalCalculations.importeTotal,
        formaPago,
        nota: cleanNota,
      });
      setIsModalOpen(false);
      setEditingId(null);
      setNota('');
      return;
    }

    addVenta({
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

  const quickButtons: QuickDatePreset[] = ['Hoy', 'Semana', 'Todo'];

  return (
    <div className="space-y-3 pb-10">
      {/* Header Row 2: Date Filters + Quick Buttons + Restablecer + Cliente + Vale + "+ Nueva Venta" */}
      <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Desde:</label>
              <input
                type="date"
                value={fechaDesde}
                onChange={(e) => setDateRange(e.target.value, fechaHasta)}
                className="w-36 h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              />
            </div>
            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Hasta:</label>
              <input
                type="date"
                value={fechaHasta}
                onChange={(e) => setDateRange(fechaDesde, e.target.value)}
                className="w-36 h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              />
            </div>

            <div className="flex items-center gap-1">
              {quickButtons.map((btn) => (
                <button
                  key={btn}
                  type="button"
                  onClick={() => applyQuickPreset(btn)}
                  className="px-2 py-1 text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded transition-colors"
                >
                  {btn}
                </button>
              ))}
              <button
                type="button"
                onClick={() => applyQuickPreset('Restablecer')}
                className="px-2 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded border border-amber-200 transition-colors"
              >
                Restablecer
              </button>
            </div>

            {/* Cliente filter */}
            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Cliente:</label>
              <select
                value={clienteFiltro}
                onChange={(e) => setClienteFiltro(e.target.value)}
                className="h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              >
                <option value="Todos">Todos</option>
                {clientOptions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* No. de Vale filter */}
            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Vale:</label>
              <input
                type="text"
                placeholder="Buscar vale..."
                value={searchVale}
                onChange={(e) => setSearchVale(e.target.value)}
                className="w-24 h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              />
            </div>

            <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer select-none pl-1">
              <input
                type="checkbox"
                checked={showAnulados}
                onChange={(e) => {
                  setCurrentPage(1);
                  setShowAnulados(e.target.checked);
                }}
                className="rounded border-gray-300 text-rose-600 focus:ring-rose-500"
              />
              <span>Mostrar anulados</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleOpenNew}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md flex items-center gap-1.5 shadow-xs transition-colors shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Venta</span>
          </button>
        </div>
      </div>

      {/* Sales Table: No. | No. de Vale | Fecha | Cliente | Detalle (productos) | Importe Total | Acciones (SIN columna Cantidad) */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
             <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                <th className="py-2 px-3 w-12 text-center">No.</th>
                <th className="py-2 px-3 w-24">No. de Vale</th>
                <th className="py-2 px-3 w-28">Fecha</th>
                <th className="py-2 px-3 w-32">Cliente</th>
                <th className="py-2 px-3">Detalle (productos)</th>
                <th className="py-2 px-3 text-right w-32">Importe Total</th>
                <th className="py-2 px-3 w-36">Usuario / Registro</th>
                <th className="py-2 px-3 text-center w-24">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-500">
                    <p className="text-xs">No hay ventas registradas en el intervalo seleccionado.</p>
                    <button
                      type="button"
                      onClick={handleOpenNew}
                      className="mt-2 text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Registrar primera venta
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item, index) => {
                  const consecutive = (currentPage - 1) * pageSize + index + 1;
                  const isAnnulled = !isActiveRecord(item);
                  const detalleStr = item.lineas
                    .map((l) => `${l.producto} (${l.cantidad})`)
                    .join(', ');

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isAnnulled ? 'bg-rose-50/40 text-gray-500' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-3 text-center text-gray-400 font-mono text-[11px]">
                        {consecutive}
                      </td>
                      <td className="py-2 px-3 font-bold text-gray-900 font-mono">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={isAnnulled ? 'line-through text-rose-700' : ''}>
                            #{item.vale}
                          </span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-sans font-semibold ${
                              item.formaPago === 'Transferencia'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {item.formaPago === 'Transferencia' ? 'Transf.' : 'Efec.'}
                          </span>
                          {billedFacturaByValeId.has(item.id) && (
                            <span
                              title={`Incluido en Factura ${billedFacturaByValeId.get(item.id)}`}
                              className="px-1.5 py-0.2 rounded text-[10px] font-sans font-semibold bg-indigo-100 text-indigo-800"
                            >
                              {billedFacturaByValeId.get(item.id)}
                            </span>
                          )}
                          {isAnnulled && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-sans font-bold bg-rose-100 text-rose-800">
                              Anulado
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-gray-800">{formatDate(item.fecha)}</td>
                      <td className="py-2 px-3 font-medium text-gray-900">{item.cliente}</td>
                      <td className="py-2 px-3 text-gray-600 max-w-xs">
                        <div className={`truncate ${isAnnulled ? 'line-through' : ''}`} title={detalleStr}>
                          {detalleStr}
                        </div>
                        {item.nota && (
                          <div
                            className="text-[10px] text-amber-700 italic truncate"
                            title={`Nota: ${item.nota}`}
                          >
                            Nota: {item.nota}
                          </div>
                        )}
                        {isAnnulled && (item.anuladoPor || item.motivoAnulacion) && (
                          <div className="text-[10px] text-rose-700 truncate">
                            Anulado{item.anuladoPor ? ` por ${getUserDisplayName(item.anuladoPor)}` : ''}
                            {item.motivoAnulacion ? `: ${item.motivoAnulacion}` : ''}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-bold ${
                          isAnnulled ? 'line-through text-rose-700' : 'text-gray-900'
                        }`}
                      >
                        {formatNumber(item.importeTotal)}
                      </td>
                      <td className="py-2 px-3 text-gray-700 font-mono text-[11px]">
                        <div className="font-bold text-slate-900">
                          {getUserDisplayName(item.usuarioResponsable || item.modificadoPor)}
                        </div>
                        <div className="text-[10px] text-gray-500">
                          {item.modificadoPor
                            ? `Act: ${formatAuditTimestamp(item.fechaModificacion)}`
                            : `Reg: ${formatAuditTimestamp(item.fechaRegistro, item.fecha)}`}
                        </div>
                        {isAnnulled && item.anuladoPor && (
                          <div className="text-[10px] text-rose-700">
                            Anul: {getUserDisplayName(item.anuladoPor)} ({formatAuditTimestamp(item.fechaAnulacion)})
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingVenta(item)}
                            className="p-1 text-gray-500 hover:text-indigo-700 rounded transition-colors"
                            title="Ver detalle de venta"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {isAnnulled ? (
                            <span className="text-[10px] font-semibold text-rose-700 italic">
                              Anulado
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(item)}
                                className="p-1 text-gray-500 hover:text-amber-600 rounded transition-colors"
                                title="Editar vale"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingId(item.id)}
                                className="p-1 text-gray-500 hover:text-rose-600 rounded transition-colors"
                                title="Anular vale"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination controls */}
        {totalPages > 1 && (
          <div className="px-3 py-2 bg-slate-50 border-t border-gray-200 flex items-center justify-between text-xs text-gray-600">
            <span>
              Total: {filteredVentas.length} vales (Página {currentPage} de {totalPages})
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2 py-1 border border-gray-300 rounded bg-white disabled:opacity-40 hover:bg-gray-100"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2 py-1 border border-gray-300 rounded bg-white disabled:opacity-40 hover:bg-gray-100"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal Nueva/Editar Venta */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
          <div className="bg-white rounded-lg shadow-xl max-w-xl w-full p-3 sm:p-4 space-y-2.5 animate-in fade-in duration-150 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <div className="flex items-baseline gap-2">
                <h3 className="font-bold text-sm text-gray-900">
                  {editingId ? 'Editar Venta' : 'Nueva Venta'}
                </h3>
                {!editingId && (
                  <span className="text-xs font-mono font-bold text-amber-600">
                    Vale sugerido: #{getNextValeNumber()}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-600 text-sm"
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
                      if (!editingId) {
                        setRows((prev) =>
                          prev.map((r) => {
                            if (r.priceEditable) return r;
                            const prodObj = data.productos.find((p) => p.nombre === r.producto);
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

              {/* Forma de Pago: Efectivo (por defecto) o Transferencia */}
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

              {/* Dynamic Rows: Producto | Cantidad | Precio (bloqueado hasta editar) | Editar | Importe */}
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
                            className={`p-1 rounded transition-colors ${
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
              <button
                type="button"
                onClick={handleAddRow}
                className="w-full py-1.5 mt-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded transition-colors flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Añadir Producto
              </button>

              {/* Bottom summary: SOLO "Importe total" */}
              <div className="flex items-center justify-between px-3 py-2 bg-slate-50 border border-gray-200 rounded font-bold text-xs text-gray-900">
                <span>Importe total:</span>
                <span className="text-sm font-black text-gray-900">
                  {formatNumber(modalCalculations.importeTotal)}
                </span>
              </div>

              {(isPriceEditingActive || nota.trim() !== '') && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-gray-700 block">
                    Nota:
                  </label>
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
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!cliente}
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded transition-colors"
                >
                  Guardar Venta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detalle de Venta */}
      {viewingVenta && (() => {
        const facturaNum = billedFacturaByValeId.get(viewingVenta.id);
        const isAnnulled = !isActiveRecord(viewingVenta);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
            <div className="bg-white rounded-lg shadow-xl max-w-lg w-full p-4 space-y-3 animate-in fade-in duration-150 max-h-[92vh] overflow-y-auto text-xs">
              <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm text-gray-900">
                    Detalle de Venta — Vale #{viewingVenta.vale}
                  </h3>
                  {isAnnulled && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                      Anulado
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setViewingVenta(null)}
                  className="text-gray-400 hover:text-gray-600 text-sm"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 border border-gray-200 rounded p-2.5">
                <div>
                  <span className="text-[10px] text-gray-500 block">Fecha</span>
                  <span className="font-semibold text-gray-900">{formatDate(viewingVenta.fecha)}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 block">Cliente</span>
                  <span className="font-semibold text-gray-900">{viewingVenta.cliente}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-500 block">Forma de pago</span>
                  <span className="font-semibold text-gray-900">{viewingVenta.formaPago || 'Efectivo'}</span>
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
                    {viewingVenta.lineas.map((l, idx) => {
                      const prodObj = data.productos.find((p) => p.nombre === l.producto);
                      const catalogPrice = prodObj ? getPrecioVigente(prodObj, viewingVenta.fecha) : null;
                      const appliedPrice = l.precioUnitario ?? (l.cantidad > 0 ? l.importe / l.cantidad : 0);
                      const priceDiffers = catalogPrice !== null && Math.abs(appliedPrice - catalogPrice) > 0.01;
                      return (
                        <tr key={idx}>
                          <td className="py-1.5 px-2.5 font-medium text-gray-900">{l.producto}</td>
                          <td className="py-1.5 px-2.5 text-right font-mono">{l.cantidad}</td>
                          <td className={`py-1.5 px-2.5 text-right font-mono font-semibold ${priceDiffers ? 'text-amber-800' : 'text-gray-900'}`}>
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
                  {formatNumber(viewingVenta.importeTotal)}
                </span>
              </div>

              {viewingVenta.nota && (
                <div className="p-2 bg-amber-50 border border-amber-200 rounded text-amber-900">
                  <span className="font-bold block text-[11px]">Nota de operación:</span>
                  <span>{viewingVenta.nota}</span>
                </div>
              )}

              <div className="p-2.5 bg-slate-50 border border-gray-200 rounded space-y-1 text-[11px] text-gray-600">
                <div>
                  <span className="font-semibold text-gray-800">Registrado por:</span>{' '}
                  {getUserDisplayName(viewingVenta.usuarioResponsable)} ({formatAuditTimestamp(viewingVenta.fechaRegistro, viewingVenta.fecha)})
                </div>
                {viewingVenta.modificadoPor && (
                  <div>
                    <span className="font-semibold text-gray-800">Última modificación:</span>{' '}
                    {getUserDisplayName(viewingVenta.modificadoPor)} ({formatAuditTimestamp(viewingVenta.fechaModificacion)})
                  </div>
                )}
                {isAnnulled && (
                  <div className="text-rose-700 font-medium">
                    Anulado por {getUserDisplayName(viewingVenta.anuladoPor)} ({formatAuditTimestamp(viewingVenta.fechaAnulacion)})
                    {viewingVenta.motivoAnulacion ? ` — Motivo: ${viewingVenta.motivoAnulacion}` : ''}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setViewingVenta(null)}
                  className="px-3 py-1.5 font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Annul confirmation modal */}
      <ConfirmModal
        isOpen={!!deletingId}
        title="Anular Venta"
        message={(() => {
          const base =
            '¿Estás seguro de que deseas anular este vale de venta? Se conservará en el historial como Anulado y su número de vale no se reutilizará.';
          if (!deletingId) return base;
          const fac = billedFacturaByValeId.get(deletingId);
          return fac
            ? `${base} Advertencia: este vale está incluido en la factura activa ${fac}; recuerda revisar o anular también esa factura.`
            : base;
        })()}
        confirmText="Anular Venta"
        showReasonInput
        onConfirm={(motivo) => {
          if (deletingId) {
            deleteVenta(deletingId, motivo);
            setDeletingId(null);
          }
        }}
        onCancel={() => setDeletingId(null)}
      />
    </div>
  );
};
