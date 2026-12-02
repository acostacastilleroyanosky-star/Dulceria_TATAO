import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  KeyRound,
  RefreshCw,
  Shield,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import {
  isPrimaryAdminEmail,
  UserFirestoreCloudStatus,
  verifyUsersFirestoreSyncStatus,
} from '../lib/firestoreStore';
import { UsuarioAutorizado } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { AuditHistoryTab } from './users/AuditHistoryTab';
import { UserFormModal } from './users/UserFormModal';
import { UsersDirectoryTab } from './users/UsersDirectoryTab';

export const UsersView: React.FC = () => {
  const {
    usuariosAutorizados,
    addUsuarioAutorizado,
    updateUsuarioAutorizado,
    deleteUsuarioAutorizado,
    syncUsersPermissions,
    pendingSyncOps,
    retryPendingSync,
    isSyncing,
    isOnline,
    historialAuditoria = [],
    currentUserRole,
  } = useApp();

  const isAdmin = currentUserRole === 'Administrador';
  const { user: authUser } = useAuth();
  const [syncResultMsg, setSyncResultMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [cloudStatusByEmail, setCloudStatusByEmail] = useState<Record<string, UserFirestoreCloudStatus>>({});
  const [isCheckingCloudStatus, setIsCheckingCloudStatus] = useState(false);
  const pendingUserSyncOps = pendingSyncOps.filter((op) => op.payload.kind === 'usuario_sync');

  const refreshCloudStatus = useCallback(async () => {
    if (!isAdmin || !isOnline || !authUser?.email) return;
    setIsCheckingCloudStatus(true);
    try {
      const statusMap = await verifyUsersFirestoreSyncStatus(
        usuariosAutorizados,
        isPrimaryAdminEmail(authUser.email)
      );
      setCloudStatusByEmail(statusMap);
    } catch {
      // Non-fatal if Firestore temporarily unreachable
    } finally {
      setIsCheckingCloudStatus(false);
    }
  }, [isAdmin, isOnline, authUser?.email, usuariosAutorizados]);

  useEffect(() => {
    void refreshCloudStatus();
  }, [refreshCloudStatus, pendingUserSyncOps.length]);

  const [activeTab, setActiveTab] = useState<'usuarios' | 'historial'>('usuarios');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterRole, setFilterRole] = useState<'Todos' | 'Administrador' | 'Operador' | 'Lector'>('Todos');

  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState<string>('Todos');
  const [auditModuleFilter, setAuditModuleFilter] = useState<string>('Todos');
  const [auditDesde, setAuditDesde] = useState<string>('');
  const [auditHasta, setAuditHasta] = useState<string>('');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UsuarioAutorizado | null>(null);
  const [deletingUser, setDeletingUser] = useState<UsuarioAutorizado | null>(null);

  // Form State
  const [email, setEmail] = useState('');
  const [nombre, setNombre] = useState('');
  const [rol, setRol] = useState<'Administrador' | 'Operador' | 'Lector'>('Operador');
  const [activo, setActivo] = useState(true);
  const [formError, setFormError] = useState('');

  const openCreateModal = () => {
    setEditingUser(null);
    setEmail('');
    setNombre('');
    setRol('Operador');
    setActivo(true);
    setFormError('');
    setIsModalOpen(true);
  };

  const openEditModal = (user: UsuarioAutorizado) => {
    setEditingUser(user);
    setEmail(user.email);
    setNombre(user.nombre || '');
    setRol(user.rol);
    setActivo(user.activo);
    setFormError('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingUser(null);
    setFormError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanNombre = nombre.trim();

    if (!cleanEmail) {
      setFormError('Por favor ingrese una dirección de correo Gmail válida.');
      return;
    }

    if (!cleanEmail.includes('@')) {
      setFormError('El correo debe contener una arroba (@) válida.');
      return;
    }

    const exists = usuariosAutorizados.some(
      (u) => u.email.toLowerCase() === cleanEmail && (!editingUser || u.id !== editingUser.id)
    );

    if (exists) {
      setFormError(`Ya existe un usuario registrado con el correo ${cleanEmail}`);
      return;
    }

    if (editingUser) {
      updateUsuarioAutorizado(editingUser.id, {
        email: cleanEmail,
        nombre: cleanNombre || cleanEmail.split('@')[0],
        rol,
        activo,
      });
    } else {
      addUsuarioAutorizado({
        email: cleanEmail,
        nombre: cleanNombre || cleanEmail.split('@')[0],
        rol,
        activo,
      });
    }

    closeModal();
  };

  const handleRequestDelete = (user: UsuarioAutorizado) => {
    if (user.email === 'acostacastilleroyanosky@gmail.com') {
      setSyncResultMsg({
        ok: false,
        text: 'No se puede eliminar la cuenta principal de administración del sistema.',
      });
      return;
    }
    setDeletingUser(user);
  };

  const filteredUsers = useMemo(
    () =>
      usuariosAutorizados.filter((u) => {
        const matchesSearch =
          u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
          (u.nombre && u.nombre.toLowerCase().includes(searchTerm.toLowerCase()));
        const matchesRole = filterRole === 'Todos' || u.rol === filterRole;
        return matchesSearch && matchesRole;
      }),
    [usuariosAutorizados, searchTerm, filterRole]
  );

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
          item.usuarioEmail.toLowerCase().includes(q) ||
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

  const countTotal = usuariosAutorizados.length;
  const countAdmins = usuariosAutorizados.filter((u) => u.rol === 'Administrador').length;
  const countOperadores = usuariosAutorizados.filter((u) => u.rol === 'Operador').length;
  const countLectores = usuariosAutorizados.filter((u) => u.rol === 'Lector').length;

  return (
    <div className="space-y-6">
      {/* Banner Superior Explicativo */}
      <div className="bg-gradient-to-r from-amber-700 via-amber-800 to-amber-900 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 w-80 h-full opacity-10 pointer-events-none flex items-center justify-end pr-8">
          <KeyRound className="w-56 h-56" />
        </div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="bg-amber-600/60 text-amber-100 text-xs px-2.5 py-0.5 rounded-full font-medium border border-amber-400/30 flex items-center gap-1">
                <Shield className="w-3.5 h-3.5 text-amber-200" />
                Ajustes del Sistema y Auditoría
              </span>
              <span className="text-amber-200 text-xs">Control de Acceso y Trazabilidad</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white flex items-center gap-2">
              <Users className="w-7 h-7 text-amber-300" />
              Gestión de Usuarios e Historial de Auditoría
            </h1>
            <p className="text-amber-100 text-sm mt-1 max-w-2xl leading-relaxed">
              Administre las cuentas de Google autorizadas y consulte el historial completo de accesos, modificaciones y operaciones financieras con trazabilidad por usuario.
            </p>
          </div>
          {activeTab === 'usuarios' && isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  setSyncResultMsg(null);
                  const res = await syncUsersPermissions();
                  setSyncResultMsg({ ok: res.ok, text: res.message });
                  void refreshCloudStatus();
                }}
                disabled={isSyncing || !isOnline}
                className="inline-flex items-center gap-2 bg-amber-600/80 hover:bg-amber-600 disabled:opacity-50 text-white font-semibold px-3.5 py-2.5 rounded-xl border border-amber-400/40 shadow transition-colors cursor-pointer text-sm"
                title="Verifica y sincroniza los correos y roles con email_roles y allowedEmails en Firestore"
              >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? 'Sincronizando...' : 'Sincronizar permisos'}</span>
              </button>
              <button
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 bg-white text-amber-900 hover:bg-amber-50 font-semibold px-4 py-2.5 rounded-xl shadow transition-colors cursor-pointer"
              >
                <UserPlus className="w-5 h-5 text-amber-700" />
                Añadir Usuario
              </button>
            </div>
          )}
        </div>
      </div>

      {!isAdmin && activeTab === 'usuarios' && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-center gap-2">
          <Shield className="w-4 h-4 text-amber-700 shrink-0" />
          <span>
            Tu rol actual es <strong>{currentUserRole || 'Lector'}</strong> (modo consulta en Usuarios). La creación, edición y revocación de cuentas están reservadas para el rol <strong>Administrador</strong>.
          </span>
        </div>
      )}

      {isAdmin && activeTab === 'usuarios' && pendingUserSyncOps.length > 0 && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-3.5 text-xs text-rose-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="font-bold flex items-center gap-1.5 text-rose-900">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                {pendingUserSyncOps.length} cambio(s) de usuario pendiente(s) de confirmar en Firestore
              </span>
            </div>
            <p className="text-[11px] text-rose-800">
              Mientras no se confirmen en Firestore, los nuevos correos no podrán autenticarse en otros dispositivos.
              {pendingUserSyncOps.find((op) => op.lastError)?.lastError
                ? ` Error: ${pendingUserSyncOps.find((op) => op.lastError)?.lastError}`
                : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await retryPendingSync();
            }}
            disabled={!isOnline || isSyncing}
            className="px-3 py-1.5 bg-rose-700 hover:bg-rose-800 disabled:opacity-50 text-white rounded-lg font-semibold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>Reintentar ahora</span>
          </button>
        </div>
      )}

      {isAdmin && activeTab === 'usuarios' && syncResultMsg && (
        <div
          className={`rounded-xl p-3 text-xs border flex items-center justify-between gap-2 ${
            syncResultMsg.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{syncResultMsg.text}</span>
          <button
            type="button"
            onClick={() => setSyncResultMsg(null)}
            className="text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Pestañas de Navegación */}
      <div className="flex items-center gap-3 border-b border-stone-200 pb-3">
        <button
          onClick={() => setActiveTab('usuarios')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'usuarios'
              ? 'bg-amber-800 text-white shadow'
              : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-50'
          }`}
        >
          <Users className="w-4 h-4" />
          Usuarios Autorizados ({countTotal})
        </button>
        <button
          onClick={() => setActiveTab('historial')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'historial'
              ? 'bg-amber-800 text-white shadow'
              : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-50'
          }`}
        >
          <Activity className="w-4 h-4" />
          Historial de Accesos y Modificaciones ({historialAuditoria.length})
        </button>
      </div>

      {activeTab === 'usuarios' ? (
        <UsersDirectoryTab
          isAdmin={isAdmin}
          searchTerm={searchTerm}
          filterRole={filterRole}
          filteredUsers={filteredUsers}
          countTotal={countTotal}
          countAdmins={countAdmins}
          countOperadores={countOperadores}
          countLectores={countLectores}
          cloudStatusByEmail={cloudStatusByEmail}
          isCheckingCloudStatus={isCheckingCloudStatus}
          onSearchTermChange={setSearchTerm}
          onFilterRoleChange={setFilterRole}
          onEditUser={openEditModal}
          onToggleUserActive={(user) => updateUsuarioAutorizado(user.id, { activo: !user.activo })}
          onRequestDeleteUser={handleRequestDelete}
        />
      ) : (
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
      )}

      <UserFormModal
        isOpen={isModalOpen}
        editingUser={editingUser}
        email={email}
        nombre={nombre}
        rol={rol}
        activo={activo}
        formError={formError}
        onEmailChange={setEmail}
        onNombreChange={setNombre}
        onRolChange={setRol}
        onActivoChange={setActivo}
        onSubmit={handleSubmit}
        onClose={closeModal}
      />

      <ConfirmModal
        isOpen={!!deletingUser}
        title="Revocar Acceso de Usuario"
        message={
          deletingUser
            ? `¿Está seguro de revocar el acceso a "${deletingUser.nombre || deletingUser.email}"?`
            : ''
        }
        confirmText="Revocar acceso"
        onConfirm={() => {
          if (deletingUser) {
            deleteUsuarioAutorizado(deletingUser.id);
            setDeletingUser(null);
          }
        }}
        onCancel={() => setDeletingUser(null)}
      />
    </div>
  );
};
