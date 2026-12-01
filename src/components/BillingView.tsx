import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { formatNumber, isActiveRecord } from '../lib/calculations';
import { FacturaItem } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { useEscToClose } from '../hooks/useEscToClose';
import { Plus, Search } from 'lucide-react';
import { BillingTable } from './billing/BillingTable';
import { BillingInvoiceModal } from './billing/BillingInvoiceModal';
import { BillingDetailModal } from './billing/BillingDetailModal';

export const BillingView: React.FC = () => {
  const {
    data,
    fechaDesde,
    fechaHasta,
    setDateRange,
    addFactura,
    deleteFactura,
    getNextFacturaNumber,
  } = useApp();

  // Filters for Billing view
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [clienteFiltro, setClienteFiltro] = useState<string>('Todos');
  const [showAnulados, setShowAnulados] = useState<boolean>(false);

  // Pagination (20 rows per page)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 20;

  // Modals state
  const [isNewModalOpen, setIsNewModalOpen] = useState<boolean>(false);
  const [activeFactura, setActiveFactura] = useState<FacturaItem | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEscToClose(() => {
    if (activeFactura) setActiveFactura(null);
    else if (isNewModalOpen) setIsNewModalOpen(false);
  });

  // Map of vales already included in active invoices to prevent duplicates
  const billedValeFacturaMap = useMemo(() => {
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

  // Filtered invoices list
  const filteredFacturas = useMemo(() => {
    const list = data.facturas || [];
    return list
      .filter((f) => (showAnulados ? true : isActiveRecord(f)))
      .filter((f) => f.fecha >= fechaDesde && f.fecha <= fechaHasta)
      .filter((f) => (clienteFiltro === 'Todos' ? true : f.cliente === clienteFiltro))
      .filter((f) => {
        if (!searchTerm.trim()) return true;
        const q = searchTerm.toLowerCase();
        return (
          f.numero.toLowerCase().includes(q) ||
          f.cliente.toLowerCase().includes(q) ||
          f.valesDetalle.some((v) => v.vale.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.numero.localeCompare(a.numero));
  }, [data.facturas, showAnulados, fechaDesde, fechaHasta, clienteFiltro, searchTerm]);

  // Summary metric cards (always active invoices only)
  const activeFilteredFacturas = useMemo(
    () => filteredFacturas.filter(isActiveRecord),
    [filteredFacturas]
  );
  const totalFacturas = activeFilteredFacturas.length;
  const clientesFacturadosCount = new Set(activeFilteredFacturas.map((f) => f.cliente)).size;
  const totalFacturadoSum = activeFilteredFacturas.reduce((s, f) => s + f.importeTotal, 0);

  const totalPages = Math.ceil(filteredFacturas.length / pageSize) || 1;
  const paginatedFacturas = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredFacturas.slice(start, start + pageSize);
  }, [filteredFacturas, currentPage, pageSize]);

  return (
    <div className="space-y-3 pb-10">
      {/* Header Row: Live Search + Cliente + Desde/Hasta + "+ Nueva Factura" */}
      <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Live Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-gray-400" />
              <input
                type="text"
                placeholder="Buscar cliente o vale..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-44 sm:w-56 h-7 pl-8 pr-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              />
            </div>

            {/* Client Filter */}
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

            {/* Date Filters (synced with global) */}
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
            onClick={() => setIsNewModalOpen(true)}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Factura</span>
          </button>
        </div>
      </div>

      {/* Main View: Tarjetas Resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-gray-200 rounded-lg p-3 shadow-2xs">
          <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider block">
            Facturas Emitidas
          </span>
          <span className="text-lg font-black text-gray-900 mt-1 block">
            {totalFacturas}
          </span>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-3 shadow-2xs">
          <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider block">
            Clientes Facturados
          </span>
          <span className="text-lg font-black text-gray-900 mt-1 block">
            {clientesFacturadosCount}
          </span>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-3 shadow-2xs">
          <span className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider block">
            Total Facturado
          </span>
          <span className="text-lg font-black text-emerald-800 mt-1 block">
            {formatNumber(totalFacturadoSum)}
          </span>
        </div>
      </div>

      {/* Invoices Table */}
      <BillingTable
        facturas={filteredFacturas}
        paginatedFacturas={paginatedFacturas}
        currentPage={currentPage}
        pageSize={pageSize}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        onOpenNewInvoice={() => setIsNewModalOpen(true)}
        onViewFactura={setActiveFactura}
        onPrintFactura={(item) => {
          setActiveFactura(item);
          setTimeout(() => window.print(), 200);
        }}
        onWhatsAppFactura={setActiveFactura}
        onDeleteFactura={setDeletingId}
      />

      {/* Modal "+ Nueva Factura" */}
      <BillingInvoiceModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        data={data}
        fechaDesde={fechaDesde}
        fechaHasta={fechaHasta}
        clientOptions={clientOptions}
        billedValeFacturaMap={billedValeFacturaMap}
        onAddFactura={addFactura}
        getNextFacturaNumber={getNextFacturaNumber}
      />

      {/* Documento de Factura (Print/PDF and WhatsApp Modal) */}
      <BillingDetailModal
        factura={activeFactura}
        onClose={() => setActiveFactura(null)}
      />

      {/* Annul confirmation modal */}
      <ConfirmModal
        isOpen={!!deletingId}
        title="Anular Factura"
        message="¿Estás seguro de que deseas anular esta factura? Se conservará en el historial y su numeración no se reutilizará; los vales de venta asociados seguirán activos."
        confirmText="Anular Factura"
        showReasonInput
        onConfirm={(motivo) => {
          if (deletingId) {
            deleteFactura(deletingId, motivo);
            setDeletingId(null);
          }
        }}
        onCancel={() => setDeletingId(null)}
      />
    </div>
  );
};
