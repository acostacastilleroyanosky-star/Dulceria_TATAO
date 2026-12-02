import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import {
  Menu,
  LogOut,
  User as UserIcon,
  HardDrive,
} from 'lucide-react';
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
    currentUserRole,
  } = useApp();
  const { user, signInWithGoogle, signOut } = useAuth();
  const [isBackupModalOpen, setIsBackupModalOpen] = useState<boolean>(false);

  const canRestoreBackup = !user || !currentUserRole || currentUserRole === 'Administrador';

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

          {user ? (
            <div className="flex items-center gap-1.5 bg-slate-100 pl-2 pr-1.5 py-1 rounded-full border border-slate-200">
              <span className="text-[11px] font-semibold text-slate-700 max-w-[100px] truncate hidden sm:inline">
                {user.displayName || user.email?.split('@')[0]}
              </span>
              {currentUserRole && (
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.2 rounded-full border ${
                    currentUserRole === 'Administrador'
                      ? 'bg-amber-100 text-amber-900 border-amber-300'
                      : currentUserRole === 'Operador'
                      ? 'bg-blue-100 text-blue-900 border-blue-300'
                      : 'bg-stone-200 text-stone-800 border-stone-300'
                  }`}
                  title={`Rol del usuario: ${currentUserRole}`}
                >
                  {currentUserRole}
                </span>
              )}
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt="Usuario"
                  className="w-5 h-5 rounded-full object-cover"
                />
              ) : (
                <div className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center text-[10px] font-bold">
                  {(user.displayName || user.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <button
                type="button"
                onClick={() => signOut()}
                className="p-1 text-slate-400 hover:text-rose-600 rounded-full hover:bg-slate-200 transition-colors cursor-pointer"
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md text-xs font-semibold border border-slate-200 transition-colors cursor-pointer"
              title="Iniciar sesión con Google"
            >
              <UserIcon className="w-3.5 h-3.5 text-amber-600" />
              <span className="hidden sm:inline">Acceder</span>
            </button>
          )}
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
        canRestoreBackup={canRestoreBackup}
      />
    </header>
  );
};
