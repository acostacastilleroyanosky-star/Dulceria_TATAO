import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { UsuarioAutorizado } from '../types';
import {
  Users,
  UserPlus,
  Shield,
  ShieldAlert,
  Mail,
  CheckCircle,
  XCircle,
  Trash2,
  Edit2,
  Search,
  KeyRound,
  Info,
  UserCheck,
  Clock,
  Activity,
  RefreshCw,
} from 'lucide-react';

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
  const [syncResultMsg, setSyncResultMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const pendingUserSyncOps = pendingSyncOps.filter((op) => op.payload.kind === 'usuario_sync');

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

  const handleDelete = (user: UsuarioAutorizado) => {
    if (user.email === 'acostacastilleroyanosky@gmail.com') {
      window.alert('No se puede eliminar la cuenta principal de administración del sistema.');
      return;
    }
    const confirmed = window.confirm(
      `¿Está seguro de revocar el acceso a "${user.nombre || user.email}"?`
    );
    if (confirmed) {
      deleteUsuarioAutorizado(user.id);
    }
  };

  const filteredUsers = usuariosAutorizados.filter((u) => {
    const matchesSearch =
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.nombre && u.nombre.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesRole = filterRole === 'Todos' || u.rol === filterRole;
    return matchesSearch && matchesRole;
  });

  const auditModules = Array.from(new Set(historialAuditoria.map((item) => item.modulo))).sort((a, b) =>
    a.localeCompare(b, 'es', { sensitivity: 'base' })
  );

  const filteredAudit = historialAuditoria.filter((item) => {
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
  });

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
        <>
          {/* Tarjetas Resumen */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-stone-500 uppercase tracking-wider">Total Registrados</p>
                <p className="text-2xl font-bold text-stone-900 mt-1">{countTotal}</p>
              </div>
              <div className="w-11 h-11 rounded-lg bg-amber-50 text-amber-800 flex items-center justify-center">
                <Users className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-stone-500 uppercase tracking-wider">Administradores</p>
                <p className="text-2xl font-bold text-amber-700 mt-1">{countAdmins}</p>
              </div>
              <div className="w-11 h-11 rounded-lg bg-amber-100/70 text-amber-800 flex items-center justify-center">
                <Shield className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-stone-500 uppercase tracking-wider">Operadores</p>
                <p className="text-2xl font-bold text-blue-700 mt-1">{countOperadores}</p>
              </div>
              <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                <UserCheck className="w-6 h-6" />
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-stone-500 uppercase tracking-wider">Lectores</p>
                <p className="text-2xl font-bold text-stone-700 mt-1">{countLectores}</p>
              </div>
              <div className="w-11 h-11 rounded-lg bg-stone-100 text-stone-700 flex items-center justify-center">
                <Info className="w-6 h-6" />
              </div>
            </div>
          </div>

          {/* Barra de Filtros y Búsqueda */}
          <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-xs flex flex-col md:flex-row gap-4 items-center justify-between">
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
              <input
                type="text"
                placeholder="Buscar por correo o nombre..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-stone-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
              />
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
              <span className="text-xs font-medium text-stone-500 whitespace-nowrap">Filtrar Rol:</span>
              {(['Todos', 'Administrador', 'Operador', 'Lector'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setFilterRole(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    filterRole === r
                      ? 'bg-amber-800 text-white'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Tabla de Usuarios */}
          <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-stone-700">
                <thead className="bg-stone-50 border-b border-stone-200 text-xs font-semibold text-stone-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Usuario</th>
                    <th className="py-3 px-4">Correo Gmail</th>
                    <th className="py-3 px-4">Rol Asignado</th>
                    <th className="py-3 px-4 text-center">Estado</th>
                    <th className="py-3 px-4">Fecha Alta</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-stone-500 text-sm">
                        No se encontraron usuarios que coincidan con la búsqueda.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => {
                      const isPrimaryAdmin = user.email === 'acostacastilleroyanosky@gmail.com';
                      const initials = (user.nombre || user.email)
                        .split(' ')
                        .map((n: string) => n[0])
                        .slice(0, 2)
                        .join('')
                        .toUpperCase();

                      return (
                        <tr key={user.id} className="hover:bg-amber-50/30 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs ${
                                  user.rol === 'Administrador'
                                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                    : user.rol === 'Operador'
                                    ? 'bg-blue-100 text-blue-800 border border-blue-300'
                                    : 'bg-stone-100 text-stone-700 border border-stone-300'
                                }`}
                              >
                                {initials}
                              </div>
                              <div>
                                <p className="font-semibold text-stone-900 flex items-center gap-1.5">
                                  {user.nombre || 'Usuario'}
                                  {isPrimaryAdmin && (
                                    <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-1.5 py-0.2 rounded border border-amber-300">
                                      Principal
                                    </span>
                                  )}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 font-mono text-xs text-stone-600">
                              <Mail className="w-3.5 h-3.5 text-stone-400" />
                              <span>{user.email}</span>
                            </div>
                          </td>

                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                                user.rol === 'Administrador'
                                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                  : user.rol === 'Operador'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : 'bg-stone-100 text-stone-700 border border-stone-200'
                              }`}
                            >
                              <Shield className="w-3 h-3" />
                              {user.rol}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-center">
                            <button
                              onClick={() => {
                                if (isPrimaryAdmin || !isAdmin) return;
                                updateUsuarioAutorizado(user.id, { activo: !user.activo });
                              }}
                              disabled={isPrimaryAdmin || !isAdmin}
                              title={
                                !isAdmin
                                  ? 'Solo los administradores pueden cambiar el estado del usuario'
                                  : isPrimaryAdmin
                                  ? 'No se puede desactivar el administrador principal'
                                  : 'Clic para alternar estado'
                              }
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium transition-opacity ${
                                user.activo
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                  : 'bg-rose-100 text-rose-800 hover:bg-rose-200'
                              } ${isPrimaryAdmin || !isAdmin ? 'opacity-80 cursor-not-allowed' : 'cursor-pointer'}`}
                            >
                              {user.activo ? (
                                <>
                                  <CheckCircle className="w-3 h-3 text-emerald-600" />
                                  Activo
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3 h-3 text-rose-600" />
                                  Inactivo
                                </>
                              )}
                            </button>
                          </td>

                          <td className="py-3 px-4 text-xs text-stone-500">
                            {user.fechaAgregado}
                          </td>

                          <td className="py-3 px-4 text-right">
                            {isAdmin ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => openEditModal(user)}
                                  className="p-1.5 text-stone-500 hover:text-amber-800 hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
                                  title="Editar usuario"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                {!isPrimaryAdmin && (
                                  <button
                                    onClick={() => handleDelete(user)}
                                    className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                    title="Revocar acceso"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] text-stone-400 italic">Solo lectura</span>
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
      ) : (
        <>
          {/* Historial de Accesos y Modificaciones */}
          <div className="bg-white rounded-xl p-4 border border-stone-200 shadow-xs space-y-3">
            <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
              <div className="relative w-full lg:w-80">
                <Search className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                <input
                  type="text"
                  placeholder="Buscar en historial (usuario, módulo, detalle...)"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-stone-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-medium text-stone-500">Módulo:</span>
                  <select
                    value={auditModuleFilter}
                    onChange={(e) => setAuditModuleFilter(e.target.value)}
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
                    onChange={(e) => setAuditDesde(e.target.value)}
                    className="h-8 px-2 border border-stone-300 rounded-lg bg-white text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="flex items-center gap-1.5 text-xs">
                  <span className="font-medium text-stone-500">Hasta:</span>
                  <input
                    type="date"
                    value={auditHasta}
                    onChange={(e) => setAuditHasta(e.target.value)}
                    className="h-8 px-2 border border-stone-300 rounded-lg bg-white text-xs text-stone-800 focus:outline-hidden focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                {(auditSearch || auditActionFilter !== 'Todos' || auditModuleFilter !== 'Todos' || auditDesde || auditHasta) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuditSearch('');
                      setAuditActionFilter('Todos');
                      setAuditModuleFilter('Todos');
                      setAuditDesde('');
                      setAuditHasta('');
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 w-full overflow-x-auto pb-1">
              <span className="text-xs font-medium text-stone-500 whitespace-nowrap">Filtrar Acción:</span>
              {(['Todos', 'Acceso / Login', 'Creación', 'Modificación', 'Cambio de Rol', 'Anulación', 'Eliminación'] as const).map((act) => (
                <button
                  key={act}
                  onClick={() => setAuditActionFilter(act)}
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
      )}

      {/* Modal Crear / Editar Usuario */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="px-6 py-4 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-800" />
                {editingUser ? 'Editar Usuario Autorizado' : 'Añadir Usuario Autorizado'}
              </h2>
              <button
                onClick={closeModal}
                className="text-stone-400 hover:text-stone-600 text-lg font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1">
                  Correo Electrónico (Gmail / Google Workspace) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
                  <input
                    type="email"
                    required
                    placeholder="ejemplo@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-stone-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                  />
                </div>
                <p className="text-[11px] text-stone-500 mt-1">
                  El usuario podrá acceder validando su cuenta de Google.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1">
                  Nombre Completo / Apodo
                </label>
                <input
                  type="text"
                  placeholder="Ej: Carlos Panadero o Maité"
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1">
                  Rol y Permisos en el Sistema <span className="text-rose-500">*</span>
                </label>
                <div className="space-y-2">
                  {[
                    {
                      role: 'Administrador' as const,
                      desc: 'Acceso total: puede modificar ajustes, usuarios, parámetros y repartos.',
                    },
                    {
                      role: 'Operador' as const,
                      desc: 'Registro diario: ventas, producción, recetas, materiales y gastos.',
                    },
                    {
                      role: 'Lector' as const,
                      desc: 'Solo lectura: visualización de balances, reportes y conciliaciones.',
                    },
                  ].map((item) => (
                    <label
                      key={item.role}
                      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        rol === item.role
                          ? 'border-amber-600 bg-amber-50/50'
                          : 'border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="userRole"
                        value={item.role}
                        checked={rol === item.role}
                        onChange={() => setRol(item.role)}
                        className="mt-0.5 text-amber-800 focus:ring-amber-500"
                      />
                      <div>
                        <p className="text-sm font-semibold text-stone-900">{item.role}</p>
                        <p className="text-xs text-stone-500 mt-0.5">{item.desc}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs font-semibold text-stone-700 uppercase tracking-wider">
                  Estado del Acceso
                </span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activo}
                    onChange={(e) => setActivo(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-stone-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-stone-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-800"></div>
                  <span className="ml-2 text-xs font-medium text-stone-700">
                    {activo ? 'Activo' : 'Inactivo'}
                  </span>
                </label>
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-stone-200">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 border border-stone-300 text-stone-700 text-sm font-medium rounded-lg hover:bg-stone-50 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-800 hover:bg-amber-900 text-white text-sm font-semibold rounded-lg shadow transition-colors cursor-pointer"
                >
                  {editingUser ? 'Guardar Cambios' : 'Añadir Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
