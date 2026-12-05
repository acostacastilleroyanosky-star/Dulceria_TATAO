import React, { useMemo, useState } from 'react';
import { Activity, FileText } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AuditHistoryTab } from './users/AuditHistoryTab';

export const UsersView: React.FC = () => {
  const { historialAuditoria = [] } = useApp();

  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState<string>('Todos');
  const [auditModuleFilter, setAuditModuleFilter] = useState<string>('Todos');
  const [auditDesde, setAuditDesde] = useState<string>('');
  const [auditHasta, setAuditHasta] = useState<string>('');

  const auditModules = useMemo(
    () =>
      Array.from(new Set(historialAuditoria.map((item) => item.modulo))).sort((a, b) =>
        a.localeCompare(b, 'es', { sensitivity: 'base' })
      ),
    [historialAuditoria]
  );

  const filteredAudit = useMemo(
    () =>
      historialAuditoria.filter((item) => {
        const q = auditSearch.toLowerCase();
        const matchesSearch =
          !q ||
          item.nombreUsuario.toLowerCase().includes(q) ||
          item.modulo.toLowerCase().includes(q) ||
          item.descripcion.toLowerCase().includes(q) ||
          (item.detalles && item.detalles.toLowerCase().includes(q));
        const matchesAction = auditActionFilter === 'Todos' || item.accion === auditActionFilter;
        const matchesModule = auditModuleFilter === 'Todos' || item.modulo === auditModuleFilter;
        const itemDay = item.fecha ? item.fecha.slice(0, 10) : '';
        const matchesDesde = !auditDesde || (itemDay !== '' && itemDay >= auditDesde);
        const matchesHasta = !auditHasta || (itemDay !== '' && itemDay <= auditHasta);
        return matchesSearch && matchesAction && matchesModule && matchesDesde && matchesHasta;
      }),
    [historialAuditoria, auditSearch, auditActionFilter, auditModuleFilter, auditDesde, auditHasta]
  );

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-amber-700 via-amber-800 to-amber-900 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 w-80 h-full opacity-10 pointer-events-none flex items-center justify-end pr-8">
          <FileText className="w-56 h-56" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="bg-amber-600/60 text-amber-100 text-xs px-2.5 py-0.5 rounded-full font-medium border border-amber-400/30 flex items-center gap-1">
                <Activity className="w-3.5 h-3.5 text-amber-200" />
                Ajustes del Sistema y Auditoría
              </span>
              <span className="text-amber-200 text-xs">
                Trazabilidad de Operaciones ({historialAuditoria.length})
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Activity className="w-7 h-7 text-amber-300" />
              Historial de Auditoría y Operaciones
            </h1>
            <p className="text-amber-100 text-sm mt-1 max-w-2xl leading-relaxed">
              Consulte el registro completo de creaciones, modificaciones, anulaciones y operaciones financieras del negocio con fecha, módulo y detalle de cambios.
            </p>
          </div>
        </div>
      </div>

      <AuditHistoryTab
        auditSearch={auditSearch}
        auditActionFilter={auditActionFilter}
        auditModuleFilter={auditModuleFilter}
        auditDesde={auditDesde}
        auditHasta={auditHasta}
        auditModules={auditModules}
        filteredAudit={filteredAudit}
        onAuditSearchChange={setAuditSearch}
        onAuditActionFilterChange={setAuditActionFilter}
        onAuditModuleFilterChange={setAuditModuleFilter}
        onAuditDesdeChange={setAuditDesde}
        onAuditHastaChange={setAuditHasta}
        onClearFilters={() => {
          setAuditSearch('');
          setAuditActionFilter('Todos');
          setAuditModuleFilter('Todos');
          setAuditDesde('');
          setAuditHasta('');
        }}
      />
    </div>
  );
};
