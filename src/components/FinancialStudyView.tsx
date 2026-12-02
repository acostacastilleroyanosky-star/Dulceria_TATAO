import React, { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { calculateReparto } from '../lib/calculations';
import { computeFinancialStudy, ProductCostProfile } from '../lib/financialAnalysis';
import { QuickDatePreset, toISODate } from '../utils/dateUtils';
import {
  BookMarked,
  BookOpen,
  Calculator,
  FlaskConical,
  Landmark,
  LayoutDashboard,
  RotateCcw,
  Scale,
} from 'lucide-react';
import { StudyPrincipalTab } from './financial-study/StudyPrincipalTab';
import { StudyComparativaTab } from './financial-study/StudyComparativaTab';
import { StudyCosteoTab } from './financial-study/StudyCosteoTab';
import { StudyCajaTab } from './financial-study/StudyCajaTab';
import { StudyRepartosTab } from './financial-study/StudyRepartosTab';
import { StudyContabilidadTab } from './financial-study/StudyContabilidadTab';

type StudySubTab =
  | 'principal'
  | 'comparativa'
  | 'costeo'
  | 'diario_caja'
  | 'repartos'
  | 'contabilidad';

export const FinancialStudyView: React.FC = () => {
  const { data, fechaDesde, fechaHasta, setDateRange, applyQuickPreset } = useApp();

  const [activeTab, setActiveTab] = useState<StudySubTab>('principal');
  const [clienteFiltro, setClienteFiltro] = useState<string>('Todos');
  const [productoFiltro, setProductoFiltro] = useState<string>('Todos');
  const [incluirAdicionalReceta, setIncluirAdicionalReceta] = useState<boolean>(false);
  const [manualOverrides, setManualOverrides] = useState<Record<string, string>>({});
  const [selectedProfile, setSelectedProfile] = useState<ProductCostProfile | null>(null);

  const parsedOverrides = useMemo(() => {
    const map: Record<string, number> = {};
    Object.entries(manualOverrides).forEach(([prod, strVal]) => {
      const n = parseFloat(strVal);
      if (!isNaN(n) && n > 0) map[prod] = n;
    });
    return map;
  }, [manualOverrides]);

  const sortedClientes = useMemo(
    () =>
      [...data.clientes].sort((a, b) =>
        a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
      ),
    [data.clientes]
  );

  const study = useMemo(
    () =>
      computeFinancialStudy(data, {
        fechaDesde,
        fechaHasta,
        clienteFiltro,
        productoFiltro,
        incluirAdicionalRecetaEnCosto: incluirAdicionalReceta,
        fechaCorteCaja: toISODate(new Date()),
        manualCostOverrides: parsedOverrides,
      }),
    [data, fechaDesde, fechaHasta, clienteFiltro, productoFiltro, incluirAdicionalReceta, parsedOverrides]
  );

  const {
    summary,
    panelEstudio,
    productRows,
    profiles,
    dailyRows,
    cashComparison,
    twoAccountReconciliation,
    repartoRows,
    findings,
    conceptualAccounting,
  } = study;

  const quickButtons: QuickDatePreset[] = ['Hoy', 'Semana', 'Todo'];

  const repartoOficialRef = useMemo(() => {
    const fondoPct = data.meta.reparto?.fondoPct ?? 0.3;
    const adminPct = data.meta.reparto?.administradorPct ?? 0.2;
    const numDuenos = (data.meta.reparto?.duenos ?? ['Tatao', 'Carlos']).length;
    return calculateReparto(summary.gananciaOficialPrevista, fondoPct, adminPct, numDuenos);
  }, [summary.gananciaOficialPrevista, data.meta.reparto]);

  const hasOverrides = Object.keys(parsedOverrides).length > 0;

  const handleManualOverrideChange = (producto: string, val: string) => {
    setManualOverrides((prev) => ({
      ...prev,
      [producto]: val,
    }));
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Banner Informativo: Modo Estudio Independiente */}
      <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 shadow-2xs flex flex-wrap items-start justify-between gap-3 text-xs">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-900 shrink-0">
            <FlaskConical className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <div className="font-bold text-amber-950 text-xs sm:text-sm">
              Estudio y Comparativa Contable (Solo Consulta)
            </div>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              Los cálculos oficiales del dueño en <strong>Panel, Producción, Caja y Precios</strong>{' '}
              se mantienen intactos. Este módulo calcula aparte los costos reales desde{' '}
              <strong>Recetas y Almacén</strong>, separa ingresos, mano de obra e indirectos, y
              muestra la diferencia exacta frente al cálculo oficial.
            </p>
          </div>
        </div>
        {hasOverrides && (
          <button
            type="button"
            onClick={() => setManualOverrides({})}
            className="px-2.5 py-1 text-[11px] font-semibold bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded flex items-center gap-1 shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Limpiar simulaciones</span>
          </button>
        )}
      </div>

      {/* Barra de Filtros + Opciones de Estudio */}
      <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-2xs space-y-2.5">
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
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Cliente:</label>
              <select
                value={clienteFiltro}
                onChange={(e) => setClienteFiltro(e.target.value)}
                className="h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              >
                <option value="Todos">Todos</option>
                {sortedClientes.map((c) => (
                  <option key={c.id} value={c.nombre}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 text-xs">
              <label className="text-gray-500 font-medium">Producto:</label>
              <select
                value={productoFiltro}
                onChange={(e) => setProductoFiltro(e.target.value)}
                className="h-7 px-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
              >
                <option value="Todos">Todos</option>
                {data.productos.map((p) => (
                  <option key={p.id} value={p.nombre}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Sub-navegación + Toggle % adicional receta */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'principal', label: 'Resumen y Reparto', icon: LayoutDashboard },
                { id: 'comparativa', label: 'Comparativa General', icon: Scale },
                { id: 'costeo', label: 'Costeo por Recetas', icon: BookOpen },
                { id: 'diario_caja', label: 'Detalle Diario y Caja', icon: Landmark },
                { id: 'repartos', label: `Repartos y Hallazgos (${findings.length})`, icon: Calculator },
                { id: 'contabilidad', label: 'Preparación Contable (Conceptual)', icon: BookMarked },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    isActive
                      ? 'bg-amber-500 text-slate-950 shadow-2xs'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <label className="flex items-center gap-1.5 text-[11px] text-gray-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={incluirAdicionalReceta}
              onChange={(e) => setIncluirAdicionalReceta(e.target.checked)}
              className="rounded border-gray-300 text-amber-600 focus:ring-amber-500"
            />
            <span>Incluir % adicional de receta en costo unitario</span>
          </label>
        </div>
      </div>

      {/* Sub-vistas */}
      {activeTab === 'principal' && (
        <StudyPrincipalTab
          fechaDesde={fechaDesde}
          fechaHasta={fechaHasta}
          panelEstudio={panelEstudio}
          summary={summary}
          repartoOficialRef={repartoOficialRef}
        />
      )}

      {activeTab === 'comparativa' && (
        <StudyComparativaTab
          fechaDesde={fechaDesde}
          fechaHasta={fechaHasta}
          summary={summary}
          productRows={productRows}
        />
      )}

      {activeTab === 'costeo' && (
        <StudyCosteoTab
          profiles={profiles}
          manualOverrides={manualOverrides}
          onManualOverrideChange={handleManualOverrideChange}
          selectedProfile={selectedProfile}
          onSelectProfile={setSelectedProfile}
        />
      )}

      {activeTab === 'diario_caja' && (
        <StudyCajaTab
          cashComparison={cashComparison}
          twoAccountReconciliation={twoAccountReconciliation}
          dailyRows={dailyRows}
        />
      )}

      {activeTab === 'repartos' && (
        <StudyRepartosTab repartoRows={repartoRows} findings={findings} />
      )}

      {activeTab === 'contabilidad' && (
        <StudyContabilidadTab conceptualAccounting={conceptualAccounting} />
      )}
    </div>
  );
};
