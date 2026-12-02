import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { isActiveRecord } from '../lib/calculations';
import { QuickDatePreset } from '../utils/dateUtils';
import { VentaVale } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { Plus } from 'lucide-react';
import { useEscToClose } from '../hooks/useEscToClose';
import { SalesTable } from './sales/SalesTable';
import { SalesFormModal } from './sales/SalesFormModal';
import { SaleDetailModal } from './sales/SaleDetailModal';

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
  const [editingSale, setEditingSale] = useState<VentaVale | null>(null);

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

  const clientOptions = useMemo(() => {
    const list = Array.from(new Set(data.clientes.map((c) => c.nombre)));
    if (!list.includes('Otros')) list.push('Otros');
    return list.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
  }, [data.clientes]);

  // Filtered and sorted sales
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
        const dateComp = b.fecha.localeCompare(a.fecha);
        if (dateComp !== 0) return dateComp;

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

  const handleOpenNew = () => {
    setEditingSale(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (v: VentaVale) => {
    setEditingSale(v);
    setIsModalOpen(true);
  };

  const quickButtons: QuickDatePreset[] = ['Hoy', 'Semana', 'Todo'];

  return (
    <div className="space-y-3 pb-10">
      {/* Header Row: Date Filters + Quick Buttons + Restablecer + Cliente + Vale + "+ Nueva Venta" */}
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
                  className="px-2 py-1 text-[11px] font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded transition-colors cursor-pointer"
                >
                  {btn}
                </button>
              ))}
              <button
                type="button"
                onClick={() => applyQuickPreset('Restablecer')}
                className="px-2 py-1 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded border border-amber-200 transition-colors cursor-pointer"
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
            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Venta</span>
          </button>
        </div>
      </div>

      {/* Sales Table */}
      <SalesTable
        totalFilteredCount={filteredVentas.length}
        paginatedItems={paginatedItems}
        currentPage={currentPage}
        pageSize={pageSize}
        totalPages={totalPages}
        billedFacturaByValeId={billedFacturaByValeId}
        onPageChange={setCurrentPage}
        onOpenNew={handleOpenNew}
        onViewVenta={setViewingVenta}
        onOpenEdit={handleOpenEdit}
        onDeleteVenta={setDeletingId}
      />

      {/* Modal Nueva/Editar Venta */}
      <SalesFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingSale(null);
        }}
        editingSale={editingSale}
        productos={data.productos}
        clientOptions={clientOptions}
        getNextValeNumber={getNextValeNumber}
        onAddVenta={addVenta}
        onUpdateVenta={updateVenta}
      />

      {/* Modal Detalle de Venta */}
      <SaleDetailModal
        venta={viewingVenta}
        productos={data.productos}
        facturaNum={viewingVenta ? billedFacturaByValeId.get(viewingVenta.id) : undefined}
        onClose={() => setViewingVenta(null)}
      />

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
