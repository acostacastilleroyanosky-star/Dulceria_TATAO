import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { Menu, HardDrive } from 'lucide-react';
import { MODULE_INFO } from './header/moduleInfo';
import { SyncStatusBadge } from './header/SyncStatusBadge';
import { BackupModal } from './header/BackupModal';

interface HeaderProps {
  onOpenMobileSidebar: () => void;
  row1RightAction?: React.ReactNode;
  row2Content?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenMobileSidebar,
  row1RightAction,
  row2Content,
}) => {
  const {
    currentModule,
    isSyncing,
    isOnline,
    isFirestoreReady,
    lastCloudSync,
    pendingSyncOps,
    setIsCloudSyncModalOpen,
  } = useApp();
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(false);

  const info = MODULE_INFO[currentModule] || {
    title: currentModule.toUpperCase(),
    desc: '',
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-gray-200 shadow-xs">
      {/* Renglón 1: Hamburguesa + Título identificativo en mayúsculas + descripción breve + acciones nivel módulo */}
      <div className="h-12 px-3 sm:px-4 flex items-center justify-between gap-2 border-b border-gray-100">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileSidebar}
            className="md:hidden p-1.5 -ml-1 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md transition-colors cursor-pointer"
            aria-label="Abrir menú de navegación"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex flex-col justify-center gap-0 min-w-0">
            <h1 className="text-xs sm:text-sm font-black text-gray-900 tracking-wide leading-[1.15] truncate">
              {info.title}
            </h1>
            {info.desc && (
              <span className="text-[11px] text-gray-600 italic font-medium leading-[1.15] truncate hidden sm:block">
                {info.desc}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {row1RightAction}

          <SyncStatusBadge
            pendingSyncOps={pendingSyncOps}
            isOnline={isOnline}
            isFirestoreReady={isFirestoreReady}
            isSyncing={isSyncing}
            lastCloudSync={lastCloudSync}
            onOpenModal={() => setIsCloudSyncModalOpen(true)}
          />

          {/* Botón de Gestión de Respaldos */}
          <button
            type="button"
            onClick={() => setIsBackupModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md text-xs font-semibold border border-slate-200 transition-colors cursor-pointer"
            title="Descargar o restaurar respaldo de datos"
          >
            <HardDrive className="w-3.5 h-3.5 text-amber-700" />
            <span className="hidden sm:inline">Respaldos</span>
          </button>
        </div>
      </div>

      {/* Renglón 2: Filtros específicos del módulo + botón de acción principal verde */}
      {row2Content && (
        <div className="px-3 sm:px-4 py-2 bg-slate-50 flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 text-xs">
          {row2Content}
        </div>
      )}

      {/* Modal de Gestión de Respaldos */}
      <BackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
      />
    </header>
  );
};
