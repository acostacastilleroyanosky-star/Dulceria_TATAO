import React, { useState, useMemo } from 'react';
import { Plus, Trash2, Edit2, Eye } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  formatNumber,
  formatDate,
  getPrecioVigente,
  getPagoPorDulce,
  isActiveRecord,
  getUserDisplayName,
  formatAuditTimestamp,
} from '../lib/calculations';
import { matchRecipeForProduct, evaluateRecipeCost } from '../lib/financialAnalysis';
import { QuickDatePreset, toISODate } from '../utils/dateUtils';
import { ProduccionLote } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { useEscToClose } from '../hooks/useEscToClose';
import {
  ProductionFormModal,
  ProductionDynamicRow,
} from './production/ProductionFormModal';
import {
  ProductionDetailModal,
  ViewingLoteDetails,
} from './production/ProductionDetailModal';

export const ProductionView: React.FC = () => {
  const {
    data,
    fechaDesde,
    fechaHasta,
    setDateRange,
    applyQuickPreset,
    addProduccion,
    updateProduccion,
    deleteProduccion,
  } = useApp();

  // Pagination state (20 rows per page)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [showAnulados, setShowAnulados] = useState<boolean>(false);
  const pageSize = 20;

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fecha, setFecha] = useState<string>(toISODate(new Date()));
  const [rows, setRows] = useState<ProductionDynamicRow[]>([
    { producto: '', cantidad: '', merma: '0' },
    { producto: '', cantidad: '', merma: '0' },
  ]);

  // Batch inspection & Delete confirmation
  const [viewingLote, setViewingLote] = useState<ProduccionLote | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEscToClose(() => {
    if (viewingLote) setViewingLote(null);
    else if (isModalOpen) setIsModalOpen(false);
  });

  // Active sweet products for production (includes Masas)
  const activeProductionProducts = useMemo(() => {
    return data.productos.filter((p) => p.activo !== false);
  }, [data.productos]);

  const productOptions = useMemo(() => {
    return activeProductionProducts.map((p) => p.nombre);
  }, [activeProductionProducts]);

  // Filtered and sorted production (date descending)
  const filteredProduccion = useMemo(() => {
    return data.produccion
      .filter((p) => (showAnulados ? true : isActiveRecord(p)))
      .filter((p) => p.fecha >= fechaDesde && p.fecha <= fechaHasta)
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id));
  }, [data.produccion, showAnulados, fechaDesde, fechaHasta]);

  // Paginated items
  const totalPages = Math.ceil(filteredProduccion.length / pageSize) || 1;
  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredProduccion.slice(start, start + pageSize);
  }, [filteredProduccion, currentPage, pageSize]);

  // Open modal for new batch
  const handleOpenNew = () => {
    setEditingId(null);
    setFecha(toISODate(new Date()));
    if (activeProductionProducts.length > 0) {
      setRows(
        activeProductionProducts.map((p) => ({
          producto: p.nombre,
          cantidad: '',
          merma: '0',
        }))
      );
    } else {
      setRows([{ producto: '', cantidad: '', merma: '0' }]);
    }
    setIsModalOpen(true);
  };

  // Open modal to edit existing batch
  const handleOpenEdit = (item: ProduccionLote) => {
    setEditingId(item.id);
    setFecha(item.fecha);
    setRows([
      {
        producto: item.producto,
        cantidad: String(item.cantidad),
        merma: String(item.merma || 0),
      },
    ]);
    setIsModalOpen(true);
  };

  // Dynamic row editing: auto-append when typing quantity in the last row
  const handleRowChange = (index: number, field: keyof ProductionDynamicRow, value: string) => {
    setRows((prev) => {
      const next = prev.map((r, i) => (i === index ? { ...r, [field]: value } : r));
      if (index === next.length - 1 && field === 'cantidad' && value.trim() !== '') {
        const defaultProd = productOptions[0] || '';
        next.push({ producto: defaultProd, cantidad: '', merma: '0' });
      }
      return next;
    });
  };

  const handleRemoveRow = (index: number) => {
    setRows((prev) => {
      if (prev.length <= 1) {
        return [{ producto: productOptions[0] || '', cantidad: '', merma: '0' }];
      }
      const next = prev.filter((_, i) => i !== index);
      if (next.every((r) => r.cantidad.trim() !== '')) {
        next.push({ producto: productOptions[0] || '', cantidad: '', merma: '0' });
      }
      return next;
    });
  };

  // Calculate row amounts and bottom Costo Total
  const modalCalculations = useMemo(() => {
    let costoTotal = 0;
    const computedRows = rows.map((r) => {
      const prodObj = data.productos.find((p) => p.nombre === r.producto);
      const precioVigente = prodObj ? getPrecioVigente(prodObj, fecha) : 0;
      const cantNum = parseInt(r.cantidad, 10);
      const isValid = !isNaN(cantNum) && cantNum > 0;
      const importe = isValid ? cantNum * precioVigente : 0;
      if (isValid) costoTotal += importe;
      return {
        ...r,
        precioVigente,
        importe,
        isValid,
      };
    });
    return { computedRows, costoTotal };
  }, [rows, data.productos, fecha]);

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fecha) return;

    if (editingId) {
      const validRow = modalCalculations.computedRows[0];
      if (!validRow || !validRow.isValid) return;

      const cant = parseInt(validRow.cantidad, 10);
      const merma = parseInt(validRow.merma, 10) || 0;
      updateProduccion(editingId, {
        fecha,
        producto: validRow.producto,
        cantidad: cant,
        merma,
      });
    } else {
      const validRows = modalCalculations.computedRows.filter((r) => r.isValid);
      if (validRows.length === 0) return;

      validRows.forEach((r) => {
        const cant = parseInt(r.cantidad, 10);
        const merma = parseInt(r.merma, 10) || 0;
        addProduccion({
          fecha,
          producto: r.producto,
          cantidad: cant,
          merma,
        });
      });
    }

    setIsModalOpen(false);
  };

  const viewingLoteDetails = useMemo<ViewingLoteDetails | null>(() => {
    if (!viewingLote) return null;
    const linkedGasto = (data.gastos || []).find((g) => g.loteId === viewingLote.id);
    const pagoUnit = getPagoPorDulce(viewingLote.producto, data.meta);
    const matchedRecipe = matchRecipeForProduct(viewingLote.producto, data.recetas || []);
    const recipeEval = matchedRecipe
      ? evaluateRecipeCost(matchedRecipe, data.almacen || [], data.recetas || [])
      : null;
    const batchFactor =
      recipeEval && recipeEval.unidadesRinde > 0
        ? viewingLote.cantidad / recipeEval.unidadesRinde
        : 0;
    const mermaNum = Number(viewingLote.merma) || 0;
    const cantidadNeta = Math.max(0, viewingLote.cantidad - mermaNum);
    return {
      linkedGasto,
      pagoUnit,
      salarioCalculado: linkedGasto ? linkedGasto.importe : viewingLote.cantidad * pagoUnit,
      matchedRecipe,
      recipeEval,
      batchFactor,
      mermaNum,
      cantidadNeta,
    };
  }, [viewingLote, data.gastos, data.meta, data.recetas, data.almacen]);

  const quickButtons: QuickDatePreset[] = ['Hoy', 'Semana', 'Todo'];

  return (
    <div className="space-y-3 pb-10">
      {/* Date Filters + Quick Buttons + Restablecer + "+ Registrar Lote" */}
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
            <span>Registrar Lote</span>
          </button>
        </div>
      </div>

      {/* Production Table */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                <th className="py-2 px-3 w-12 text-center">No.</th>
                <th className="py-2 px-3 w-28">Fecha</th>
                <th className="py-2 px-3">Producto</th>
                <th className="py-2 px-3 text-right w-24">Cantidad</th>
                <th className="py-2 px-3 text-right w-20">Merma</th>
                <th className="py-2 px-3 text-right w-28">Costo</th>
                <th className="py-2 px-3 w-36">Usuario / Registro</th>
                <th className="py-2 px-3 text-center w-24">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-gray-500">
                    <p className="text-xs">No hay lotes de producción en el intervalo seleccionado.</p>
                    <button
                      type="button"
                      onClick={handleOpenNew}
                      className="mt-2 text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Registrar primer lote
                    </button>
                  </td>
                </tr>
              ) : (
                paginatedItems.map((item, index) => {
                  const consecutive = (currentPage - 1) * pageSize + index + 1;
                  const isAnnulled = !isActiveRecord(item);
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
                      <td className="py-2 px-3 font-medium text-gray-900">
                        {formatDate(item.fecha)}
                      </td>
                      <td className="py-2 px-3 font-medium text-gray-900">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={isAnnulled ? 'line-through text-rose-700' : ''}>
                            {item.producto}
                          </span>
                          {isAnnulled && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                              Anulado
                            </span>
                          )}
                        </div>
                        {isAnnulled && (item.anuladoPor || item.motivoAnulacion) && (
                          <div className="text-[10px] text-rose-700 font-normal">
                            Anulado{item.anuladoPor ? ` por ${getUserDisplayName(item.anuladoPor)}` : ''}
                            {item.motivoAnulacion ? `: ${item.motivoAnulacion}` : ''}
                          </div>
                        )}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-medium ${
                          isAnnulled ? 'line-through text-rose-700' : 'text-gray-800'
                        }`}
                      >
                        {item.cantidad}
                      </td>
                      <td className="py-2 px-3 text-right text-gray-500">{item.merma || 0}</td>
                      <td
                        className={`py-2 px-3 text-right font-medium ${
                          isAnnulled ? 'line-through text-rose-700' : 'text-gray-800'
                        }`}
                      >
                        {formatNumber(item.costo)}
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
                            onClick={() => setViewingLote(item)}
                            className="p-1 text-gray-500 hover:text-indigo-600 rounded transition-colors"
                            title="Ver detalle del lote"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          {!isAnnulled && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(item)}
                                className="p-1 text-gray-500 hover:text-amber-600 rounded transition-colors"
                                title="Editar lote"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingId(item.id)}
                                className="p-1 text-gray-500 hover:text-rose-600 rounded transition-colors"
                                title="Anular lote"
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
              Total: {filteredProduccion.length} lotes (Página {currentPage} de {totalPages})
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

      <ProductionFormModal
        isOpen={isModalOpen}
        editingId={editingId}
        fecha={fecha}
        productOptions={productOptions}
        computedRows={modalCalculations.computedRows}
        costoTotal={modalCalculations.costoTotal}
        onFechaChange={setFecha}
        onRowChange={handleRowChange}
        onRemoveRow={handleRemoveRow}
        onSubmit={handleSaveModal}
        onClose={() => setIsModalOpen(false)}
      />

      <ProductionDetailModal
        lote={viewingLote}
        details={viewingLoteDetails}
        onClose={() => setViewingLote(null)}
      />

      {/* Annul confirmation modal */}
      <ConfirmModal
        isOpen={!!deletingId}
        title="Anular Lote de Producción"
        message="¿Estás seguro de que deseas anular este lote? El lote y su gasto salarial asociado permanecerán en el historial con estado Anulado."
        confirmText="Anular Lote"
        showReasonInput
        onConfirm={(motivo) => {
          if (deletingId) {
            deleteProduccion(deletingId, motivo);
            setDeletingId(null);
          }
        }}
        onCancel={() => setDeletingId(null)}
      />
    </div>
  );
};
