import React from 'react';
import {
  CheckCircle,
  Edit2,
  Info,
  Mail,
  Search,
  Shield,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import type { UserFirestoreCloudStatus } from '../../lib/firestoreStore';
import { UsuarioAutorizado } from '../../types';

interface UsersDirectoryTabProps {
  isAdmin: boolean;
  searchTerm: string;
  filterRole: 'Todos' | 'Administrador' | 'Operador' | 'Lector';
  filteredUsers: UsuarioAutorizado[];
  countTotal: number;
  countAdmins: number;
  countOperadores: number;
  countLectores: number;
  cloudStatusByEmail?: Record<string, UserFirestoreCloudStatus>;
  isCheckingCloudStatus?: boolean;
  onSearchTermChange: (value: string) => void;
  onFilterRoleChange: (role: 'Todos' | 'Administrador' | 'Operador' | 'Lector') => void;
  onEditUser: (user: UsuarioAutorizado) => void;
  onToggleUserActive: (user: UsuarioAutorizado) => void;
  onRequestDeleteUser: (user: UsuarioAutorizado) => void;
}

export const UsersDirectoryTab: React.FC<UsersDirectoryTabProps> = ({
  isAdmin,
  searchTerm,
  filterRole,
  filteredUsers,
  countTotal,
  countAdmins,
  countOperadores,
  countLectores,
  cloudStatusByEmail,
  isCheckingCloudStatus = false,
  onSearchTermChange,
  onFilterRoleChange,
  onEditUser,
  onToggleUserActive,
  onRequestDeleteUser,
}) => {
  return (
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
            onChange={(e) => onSearchTermChange(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-stone-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <span className="text-xs font-medium text-stone-500 whitespace-nowrap">Filtrar Rol:</span>
          {(['Todos', 'Administrador', 'Operador', 'Lector'] as const).map((r) => (
            <button
              key={r}
              onClick={() => onFilterRoleChange(r)}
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
                <th className="py-3 px-4 text-center">Firestore</th>
                <th className="py-3 px-4">Fecha Alta</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-stone-500 text-sm">
                    No se encontraron usuarios que coincidan con la búsqueda.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((user) => {
                  const cleanEmail = (user.email || '').trim().toLowerCase();
                  const isPrimaryAdmin = cleanEmail === 'acostacastilleroyanosky@gmail.com';
                  const cloudStatus = cloudStatusByEmail?.[cleanEmail];
                  const isCloudReady =
                    cloudStatus &&
                    (user.activo
                      ? cloudStatus.roleDocExists &&
                        cloudStatus.roleDocActive &&
                        cloudStatus.roleMatches &&
                        cloudStatus.inAllowedEmails
                      : !cloudStatus.inAllowedEmails);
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
                            onToggleUserActive(user);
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

                      <td className="py-3 px-4 text-center">
                        {isCheckingCloudStatus && !cloudStatus ? (
                          <span className="text-[11px] text-stone-400">Verificando...</span>
                        ) : cloudStatus ? (
                          <span
                            title={
                              isCloudReady
                                ? 'Permiso confirmado en email_roles y allowedEmails de Firestore'
                                : !cloudStatus.roleDocExists
                                ? 'Falta crear documento en email_roles (pulsa Sincronizar permisos)'
                                : !cloudStatus.inAllowedEmails
                                ? 'Falta propagar en allowedEmails (pulsa Sincronizar permisos)'
                                : 'Permiso desalineado (pulsa Sincronizar permisos)'
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                              isCloudReady
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-amber-50 text-amber-900 border-amber-300'
                            }`}
                          >
                            {isCloudReady ? 'Confirmado' : 'Pendiente sync'}
                          </span>
                        ) : (
                          <span className="text-[11px] text-stone-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-xs text-stone-500">
                        {user.fechaAgregado}
                      </td>

                      <td className="py-3 px-4 text-right">
                        {isAdmin ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => onEditUser(user)}
                              className="p-1.5 text-stone-500 hover:text-amber-800 hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
                              title="Editar usuario"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            {!isPrimaryAdmin && (
                              <button
                                onClick={() => onRequestDeleteUser(user)}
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
  );
};
