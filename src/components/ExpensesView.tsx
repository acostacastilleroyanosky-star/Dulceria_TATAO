import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { formatNumber, isActiveRecord } from '../lib/calculations';
import { CategoriaGasto, GastoItem } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { useEscToClose } from '../hooks/useEscToClose';
import { Plus, Filter, ChevronDown, Check } from 'lucide-react';
import { CATEGORIAS_LIST, DisplayGastoRow } from './expenses/expensesTypes';
import { ExpensesTable } from './expenses/ExpensesTable';
import { ExpenseFormModal } from './expenses/ExpenseFormModal';

export const ExpensesView: React.FC = () => {
  const {
    data,
    fechaDesde,
    fechaHasta,
    setDateRange,
    addGasto,
    updateGasto,
    deleteGasto,
  } = useApp();

  const [selectedCategorias, setSelectedCategorias] = useState<CategoriaGasto[]>(CATEGORIAS_LIST);
  const [filtroFormaPago, setFiltroFormaPago] = useState<'Todas' | 'Efectivo' | 'Banco/Transferencia'>('Todas');
  const [filtroOrigen, setFiltroOrigen] = useState<'Todos' | 'Manual' | 'Producción' | 'Reparto'>('Todos');
  const [isCatDropdownOpen, setIsCatDropdownOpen] = useState<boolean>(false);
  const [showAnulados, setShowAnulados] = useState<boolean>(false);
  const catDropdownRef = useRef<HTMLDivElement>(null);

  // Pagination (20 rows)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 20;

  // Modal create/edit
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingExpense, setEditingExpense] = useState<DisplayGastoRow | null>(null);

  // Delete confirm
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEscToClose(() => {
    if (isModalOpen) setIsModalOpen(false);
    else if (isCatDropdownOpen) setIsCatDropdownOpen(false);
  });

  useEffect(() => {
    if (!isCatDropdownOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (catDropdownRef.current && !catDropdownRef.current.contains(event.target as Node)) {
        setIsCatDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isCatDropdownOpen]);

  const toggleCategoria = (cat: CategoriaGasto) => {
    setCurrentPage(1);
    setSelectedCategorias((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const toggleAllCategorias = () => {
    setCurrentPage(1);
    setSelectedCategorias((prev) =>
      prev.length === CATEGORIAS_LIST.length ? [] : [...CATEGORIAS_LIST]
    );
  };

  // Raw expenses filtered by date interval
  const intervalGastos = useMemo(() => {
    return data.gastos.filter((g) => g.fecha >= fechaDesde && g.fecha <= fechaHasta);
  }, [data.gastos, fechaDesde, fechaHasta]);

  // Recuadros métricos superiores (4) calculados únicamente sobre gastos Activos en el intervalo
  const topMetrics = useMemo(() => {
    let salario = 0;
    let materiales = 0;
    let electricidad = 0;
    let limpieza = 0;

    intervalGastos.filter(isActiveRecord).forEach((g) => {
      if (g.categoria === 'Salarios') {
        salario += g.importe;
      } else if (g.categoria === 'Materiales' || g.categoria === 'Materias Primas') {
        materiales += g.importe;
      } else if (g.categoria === 'Electricidad') {
        electricidad += g.importe;
      } else if (g.categoria === 'Limpieza') {
        limpieza += g.importe;
      }
    });

    return { salario, materiales, electricidad, limpieza };
  }, [intervalGastos]);

  // Consolidate active worker salaries for table display
  const consolidatedRows: DisplayGastoRow[] = useMemo(() => {
    const rows: DisplayGastoRow[] = [];
    const workerSalariesByDay: Record<string, GastoItem[]> = {};

    intervalGastos.forEach((g) => {
      const active = isActiveRecord(g);
      if (!active && !showAnulados) {
        return;
      }

      if (
        active &&
        g.categoria === 'Salarios' &&
        (g.tipoSalario === 'Trabajadores' || (!g.tipoSalario && g.concepto.startsWith('Salario ')))
      ) {
        if (!workerSalariesByDay[g.fecha]) {
          workerSalariesByDay[g.fecha] = [];
        }
        workerSalariesByDay[g.fecha].push(g);
      } else {
        let displayConcepto = g.concepto;
        if (g.tipoSalario === 'Administrador' || g.concepto.toLowerCase().includes('administrador')) {
          displayConcepto = 'Salario Administrador';
        } else if (g.concepto.toLowerCase().includes('tatao')) {
          displayConcepto = 'Salario Tatao';
        } else if (g.concepto.toLowerCase().includes('carlos')) {
          displayConcepto = 'Salario Carlos';
        }

        rows.push({
          keyId: g.id,
          fecha: g.fecha,
          categoria: g.categoria,
          concepto: displayConcepto,
          formaPago: g.formaPago || 'Efectivo',
          importe: g.importe,
          generadoPor: g.generadoPor,
          loteId: g.loteId,
          repartoId: g.repartoId,
          rawIds: [g.id],
          estadoRegistro: active ? 'Activo' : 'Anulado',
          referenciaDocumental: g.referenciaDocumental,
          usuarioResponsable: g.usuarioResponsable,
          modificadoPor: g.modificadoPor,
          anuladoPor: g.anuladoPor,
          motivoAnulacion: g.motivoAnulacion,
          fechaRegistro: g.fechaRegistro,
          fechaModificacion: g.fechaModificacion,
          fechaAnulacion: g.fechaAnulacion,
        });
      }
    });

    Object.keys(workerSalariesByDay).forEach((day) => {
      const dayItems = workerSalariesByDay[day];
      const totalAmount = dayItems.reduce((s, it) => s + it.importe, 0);

      rows.push({
        keyId: `workers-${day}`,
        fecha: day,
        categoria: 'Salarios',
        concepto: 'Salario trabajadores',
        formaPago: 'Efectivo',
        importe: totalAmount,
        generadoPor: 'Producción',
        rawIds: dayItems.map((it) => it.id),
        estadoRegistro: 'Activo',
      });
    });

    const filtered = rows
      .filter((r) =>
        selectedCategorias.length === CATEGORIAS_LIST.length
          ? true
          : selectedCategorias.includes(r.categoria)
      )
      .filter((r) => (filtroFormaPago === 'Todas' ? true : r.formaPago === filtroFormaPago))
      .filter((r) => {
        if (filtroOrigen === 'Todos') return true;
        if (filtroOrigen === 'Manual') return !r.generadoPor;
        return r.generadoPor === filtroOrigen;
      });

    return filtered.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.keyId.localeCompare(a.keyId));
  }, [intervalGastos, selectedCategorias, filtroFormaPago, filtroOrigen, showAnulados]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    CATEGORIAS_LIST.forEach((c) => {
      counts[c] = 0;
    });
    const workerDays = new Set<string>();
    intervalGastos.filter(isActiveRecord).forEach((g) => {
      if (
        g.categoria === 'Salarios' &&
        (g.tipoSalario === 'Trabajadores' || (!g.tipoSalario && g.concepto.startsWith('Salario ')))
      ) {
        if (!workerDays.has(g.fecha)) {
          workerDays.add(g.fecha);
          counts['Salarios'] = (counts['Salarios'] || 0) + 1;
        }
      } else {
        counts[g.categoria] = (counts[g.categoria] || 0) + 1;
      }
    });
    return counts;
  }, [intervalGastos]);

  const categoriaFilterSummary = useMemo(() => {
    if (selectedCategorias.length === CATEGORIAS_LIST.length) return 'Todas';
    if (selectedCategorias.length === 0) return 'Ninguna';
    if (selectedCategorias.length === 1) return selectedCategorias[0];
    if (selectedCategorias.length === 2) return selectedCategorias.join(', ');
    return `${selectedCategorias.length} seleccionadas`;
  }, [selectedCategorias]);

  const totalPages = Math.ceil(consolidatedRows.length / pageSize) || 1;
  const paginatedRows = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return consolidatedRows.slice(start, start + pageSize);
  }, [consolidatedRows, currentPage, pageSize]);

  const handleOpenNew = () => {
    setEditingExpense(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: DisplayGastoRow) => {
    if (item.generadoPor || item.estadoRegistro === 'Anulado') return;
    setEditingExpense(item);
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-3 pb-10">
      {/* Header Row: Desde/Hasta + Categorías + Pago + Origen + "+ Nuevo Gasto" */}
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

            <div className="relative flex items-center gap-1 text-xs" ref={catDropdownRef}>
              <label className="text-gray-500 font-medium">Categorías:</label>
              <button
                type="button"
                onClick={() => setIsCatDropdownOpen((o) => !o)}
                title={
                  selectedCategorias.length === CATEGORIAS_LIST.length
                    ? 'Todas las categorías'
                    : selectedCategorias.join(', ') || 'Ninguna categoría seleccionada'
                }
                className={`h-7 px-2.5 text-xs border rounded flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selectedCategorias.length < CATEGORIAS_LIST.length
                    ? 'border-amber-400 bg-amber-50 text-amber-950 font-semibold'
                    : 'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'
                }`}
              >
                <Filter
                  className={`w-3 h-3 shrink-0 ${
                    selectedCategorias.length < CATEGORIAS_LIST.length
                      ? 'text-amber-600'
                      : 'text-gray-400'
                  }`}
                />
                <span className="max-w-[170px] truncate">{categoriaFilterSummary}</span>
                <ChevronDown className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              </button>

              {isCatDropdownOpen && (
                <div className="absolute left-0 top-full mt-1 z-40 w-60 bg-white border border-gray-200 rounded-lg shadow-xl overflow-hidden animate-in fade-in duration-100">
                  <div className="px-3 py-2 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
                    <span className="text-[11px] font-bold text-gray-700 uppercase tracking-wide">
                      Filtrar categorías
                    </span>
                    <span className="text-[10px] text-gray-500">
                      {selectedCategorias.length}/{CATEGORIAS_LIST.length}
                    </span>
                  </div>

                  <div className="p-1.5 space-y-0.5 max-h-64 overflow-y-auto">
                    <button
                      type="button"
                      onClick={toggleAllCategorias}
                      className="w-full flex items-center justify-between px-2 py-1.5 text-xs font-semibold text-gray-900 hover:bg-slate-100 rounded transition-colors cursor-pointer border-b border-gray-100 mb-1"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${
                            selectedCategorias.length === CATEGORIAS_LIST.length
                              ? 'bg-amber-600 border-amber-600 text-white'
                              : selectedCategorias.length > 0
                              ? 'bg-amber-100 border-amber-500 text-amber-800 font-black'
                              : 'bg-white border-gray-300'
                          }`}
                        >
                          {selectedCategorias.length === CATEGORIAS_LIST.length ? (
                            <Check className="w-3 h-3" />
                          ) : selectedCategorias.length > 0 ? (
                            '−'
                          ) : null}
                        </span>
                        <span>(Seleccionar todo)</span>
                      </div>
                    </button>

                    {CATEGORIAS_LIST.map((cat) => {
                      const isChecked = selectedCategorias.includes(cat);
                      const count = categoryCounts[cat] || 0;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleCategoria(cat)}
                          className="w-full flex items-center justify-between px-2 py-1.5 text-xs text-gray-800 hover:bg-amber-50/70 rounded transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center ${
                                isChecked
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-gray-300'
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3" />}
                            </span>
                            <span className={isChecked ? 'font-medium text-gray-900' : 'text-gray-500'}>
                              {cat}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-gray-400">{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="px-2.5 py-1.5 bg-slate-50 border-t border-gray-200 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentPage(1);
                        setSelectedCategorias([...CATEGORIAS_LIST]);
                      }}
                      className="text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
                    >
                      Restablecer
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCatDropdownOpen(false)}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-900 text-white rounded cursor-pointer"
                    >
                      Cerrar
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Pago:</label>
              <select
                value={filtroFormaPago}
                onChange={(e) => {
                  setCurrentPage(1);
                  setFiltroFormaPago(e.target.value as 'Todas' | 'Efectivo' | 'Banco/Transferencia');
                }}
                className="h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              >
                <option value="Todas">Todas</option>
                <option value="Efectivo">Efectivo</option>
                <option value="Banco/Transferencia">Banco/Transferencia</option>
              </select>
            </div>

            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Origen:</label>
              <select
                value={filtroOrigen}
                onChange={(e) => {
                  setCurrentPage(1);
                  setFiltroOrigen(e.target.value as 'Todos' | 'Manual' | 'Producción' | 'Reparto');
                }}
                className="h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              >
                <option value="Todos">Todos</option>
                <option value="Manual">Manual</option>
                <option value="Producción">Producción</option>
                <option value="Reparto">Reparto</option>
              </select>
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
            <span>Nuevo Gasto</span>
          </button>
        </div>
      </div>

      {/* Recuadros métricos superiores (4): Salario, Materiales, Electricidad, Limpieza */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-2xs">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            Salario
          </span>
          <span className="text-sm sm:text-base font-black text-gray-900 mt-0.5 block truncate">
            {formatNumber(topMetrics.salario)}
          </span>
          <span className="text-[10px] text-gray-400 block truncate">
            Trabajadores + Admin + Dueños
          </span>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-2xs">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            Materiales
          </span>
          <span className="text-sm sm:text-base font-black text-gray-900 mt-0.5 block truncate">
            {formatNumber(topMetrics.materiales)}
          </span>
          <span className="text-[10px] text-gray-400 block truncate">
            Incluye Materias Primas
          </span>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-2xs">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            Electricidad
          </span>
          <span className="text-sm sm:text-base font-black text-gray-900 mt-0.5 block truncate">
            {formatNumber(topMetrics.electricidad)}
          </span>
          <span className="text-[10px] text-gray-400 block truncate">
            Corriente eléctrica
          </span>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-2xs">
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
            Limpieza
          </span>
          <span className="text-sm sm:text-base font-black text-gray-900 mt-0.5 block truncate">
            {formatNumber(topMetrics.limpieza)}
          </span>
          <span className="text-[10px] text-gray-400 block truncate">
            Higiene e insumos
          </span>
        </div>
      </div>

      {/* Tabla de Gastos */}
      <ExpensesTable
        totalRowsCount={consolidatedRows.length}
        paginatedRows={paginatedRows}
        currentPage={currentPage}
        pageSize={pageSize}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        onOpenNew={handleOpenNew}
        onOpenEdit={handleOpenEdit}
        onDeleteGasto={setDeletingId}
      />

      {/* Modal Nuevo/Editar Gasto */}
      <ExpenseFormModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingExpense(null);
        }}
        editingExpense={editingExpense}
        onAddGasto={addGasto}
        onUpdateGasto={updateGasto}
      />

      {/* Annul confirmation modal */}
      <ConfirmModal
        isOpen={!!deletingId}
        title="Anular Gasto"
        message="¿Estás seguro de que deseas anular este gasto? Se conservará en el historial como Anulado y dejará de afectar los cálculos."
        confirmText="Anular Gasto"
        showReasonInput
        onConfirm={(motivo) => {
          if (deletingId) {
            deleteGasto(deletingId, motivo);
            setDeletingId(null);
          }
        }}
        onCancel={() => setDeletingId(null)}
      />
    </div>
  );
};
