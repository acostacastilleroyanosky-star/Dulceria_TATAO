import React from 'react';
import { Clock, Search } from 'lucide-react';
import { HistorialAuditoriaItem } from '../../types';

interface AuditHistoryTabProps {
  auditSearch: string;
  auditActionFilter: string;
  auditModuleFilter: string;
  auditDesde: string;
  auditHasta: string;
  auditModules: string[];
  filteredAudit: HistorialAuditoriaItem[];
  onAuditSearchChange: (value: string) => void;
  onAuditActionFilterChange: (value: string) => void;
  onAuditModuleFilterChange: (value: string) => void;
  onAuditDesdeChange: (value: string) => void;
  onAuditHastaChange: (value: string) => void;
  onClearFilters: () => void;
}

const ACTION_FILTERS = [
  'Todos',
  'Acceso / Login',
  'Creación',
  'Modificación',
  'Cambio de Rol',
  'Anulación',
  'Eliminación',
] as const;

export const AuditHistoryTab: React.FC<AuditHistoryTabProps> = ({
  auditSearch,
  auditActionFilter,
  auditModuleFilter,
  auditDesde,
  auditHasta,
  auditModules,
  filteredAudit,
  onAuditSearchChange,
  onAuditActionFilterChange,
  onAuditModuleFilterChange,
  onAuditDesdeChange,
  onAuditHastaChange,
  onClearFilters,
}) => {
  const hasFilters = Boolean(
    auditSearch ||
      auditActionFilter !== 'Todos' ||
      auditModuleFilter !== 'Todos' ||
      auditDesde ||
      auditHasta
  );

  return (
    <>
      {/* Filtros del historial */}
      <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
            <input
              type="text"
              placeholder="Buscar en historial (usuario, módulo, detalle...)"
              value={auditSearch}
              onChange={(e) => onAuditSearchChange(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-stone-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-medium text-stone-500">Módulo:</span>
              <select
                value={auditModuleFilter}
                onChange={(e) => onAuditModuleFilterChange(e.target.value)}
                className="h-8 px-2 border border-stone-300 rounded-lg bg-white text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20"
              >
                <option value="Todos">Todos</option>
                {auditModules.map((mod) => (
                  <option key={mod} value={mod}>
                    {mod}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-medium text-stone-500">Desde:</span>
              <input
                type="date"
                value={auditDesde}
                onChange={(e) => onAuditDesdeChange(e.target.value)}
                className="h-8 px-2 border border-stone-300 rounded-lg bg-white text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-medium text-stone-500">Hasta:</span>
              <input
                type="date"
                value={auditHasta}
                onChange={(e) => onAuditHastaChange(e.target.value)}
                className="h-8 px-2 border border-stone-300 rounded-lg bg-white text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20"
              />
            </div>

            {hasFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="px-2.5 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 w-full overflow-x-auto pb-1">
          <span className="text-xs font-medium text-stone-500 whitespace-nowrap">Filtrar Acción:</span>
          {ACTION_FILTERS.map((act) => (
            <button
              key={act}
              onClick={() => onAuditActionFilterChange(act)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                auditActionFilter === act
                  ? 'bg-amber-800 text-white'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              {act}
            </button>
          ))}
        </div>
      </div>

      {/* Tabla de Auditoría */}
      <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-stone-700">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-500 uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Fecha y Hora</th>
                <th className="py-3 px-4">Usuario Responsable</th>
                <th className="py-3 px-4">Rol</th>
                <th className="py-3 px-4">Acción</th>
                <th className="py-3 px-4">Módulo</th>
                <th className="py-3 px-4">Descripción y Detalles</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredAudit.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-stone-500 text-sm">
                    No hay registros en el historial de accesos y modificaciones.
                  </td>
                </tr>
              ) : (
                filteredAudit.map((item) => {
                  const fechaFormateada = item.fecha
                    ? new Date(item.fecha).toLocaleString('es-ES', {
                        dateStyle: 'short',
                        timeStyle: 'medium',
                      })
                    : 'N/D';

                  const accionBg =
                    item.accion === 'Acceso / Login'
                      ? 'bg-indigo-100 text-indigo-800 border-indigo-200'
                      : item.accion === 'Creación'
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : item.accion === 'Modificación'
                      ? 'bg-blue-100 text-blue-800 border-blue-200'
                      : item.accion === 'Cambio de Rol'
                      ? 'bg-purple-100 text-purple-800 border-purple-200'
                      : item.accion === 'Anulación'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : 'bg-rose-100 text-rose-800 border-rose-200';

                  return (
                    <tr key={item.id} className="hover:bg-amber-50/30 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs text-stone-600 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-stone-400" />
                          <span>{fechaFormateada}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div>
                          <p className="font-semibold text-stone-900 text-xs">{item.nombreUsuario}</p>
                          <p className="font-mono text-[11px] text-stone-500">{item.usuarioEmail}</p>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 text-stone-700 border border-stone-200">
                          {item.rol}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${accionBg}`}>
                          {item.accion}
                        </span>
                      </td>

                      <td className="py-3 px-4 font-medium text-xs text-stone-800">
                        {item.modulo}
                      </td>

                      <td className="py-3 px-4 text-xs text-stone-600">
                        <p className="font-medium text-stone-900">{item.descripcion}</p>
                        {item.detalles && (
                          <p className="text-[11px] text-stone-500 mt-0.5 font-mono">{item.detalles}</p>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};
