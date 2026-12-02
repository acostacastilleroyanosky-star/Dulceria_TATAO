import React from 'react';
import { Mail, ShieldAlert, Users } from 'lucide-react';
import { UsuarioAutorizado } from '../../types';

interface UserFormModalProps {
  isOpen: boolean;
  editingUser: UsuarioAutorizado | null;
  email: string;
  nombre: string;
  rol: 'Administrador' | 'Operador' | 'Lector';
  activo: boolean;
  formError: string;
  onEmailChange: (value: string) => void;
  onNombreChange: (value: string) => void;
  onRolChange: (value: 'Administrador' | 'Operador' | 'Lector') => void;
  onActivoChange: (value: boolean) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

const ROLE_OPTIONS = [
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
];

export const UserFormModal: React.FC<UserFormModalProps> = ({
  isOpen,
  editingUser,
  email,
  nombre,
  rol,
  activo,
  formError,
  onEmailChange,
  onNombreChange,
  onRolChange,
  onActivoChange,
  onSubmit,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="px-6 py-4 bg-stone-50 border-b border-stone-200 flex items-center justify-between">
          <h2 className="text-lg font-bold text-stone-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-800" />
            {editingUser ? 'Editar Usuario Autorizado' : 'Añadir Usuario Autorizado'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-600 text-lg font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={onSubmit} className="p-6 space-y-4">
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
                onChange={(e) => onEmailChange(e.target.value)}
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
              onChange={(e) => onNombreChange(e.target.value)}
              className="w-full px-3 py-2 border border-stone-300 rounded-lg text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 uppercase tracking-wider mb-1">
              Rol y Permisos en el Sistema <span className="text-rose-500">*</span>
            </label>
            <div className="space-y-2">
              {ROLE_OPTIONS.map((item) => (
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
                    onChange={() => onRolChange(item.role)}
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
                onChange={(e) => onActivoChange(e.target.checked)}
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
              onClick={onClose}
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
  );
};
