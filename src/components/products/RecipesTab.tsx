import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { Receta, AlmacenItem } from '../../types';
import { getRecetaAgotados, formatNumber } from '../../lib/calculations';
import { useEscToClose } from '../../hooks/useEscToClose';
import { RecipeDetailModal } from './RecipeDetailModal';
import { RecipeEditModal } from './RecipeEditModal';
import { ConfirmModal } from '../ConfirmModal';
import {
  Plus,
  BookOpen,
  Edit2,
  Trash2,
  Eye,
  Search,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';

export const RecipesTab: React.FC = () => {
  const { data, addReceta, updateReceta, deleteReceta } = useApp();

  const [searchReceta, setSearchReceta] = useState<string>('');
  const [viewingReceta, setViewingReceta] = useState<Receta | null>(null);
  const [editingReceta, setEditingReceta] = useState<Receta | null>(null);
  const [isNewRecetaOpen, setIsNewRecetaOpen] = useState<boolean>(false);
  const [deletingRecetaId, setDeletingRecetaId] = useState<string | null>(null);

  useEscToClose(() => {
    if (viewingReceta) setViewingReceta(null);
    else if (editingReceta) setEditingReceta(null);
    else if (isNewRecetaOpen) setIsNewRecetaOpen(false);
    else if (deletingRecetaId) setDeletingRecetaId(null);
  });

  const materiales = useMemo(() => {
    return [...(data.almacen || [])].sort(
      (a, b) =>
        (a.producto || '').localeCompare(b.producto || '', 'es', { sensitivity: 'base' }) ||
        (a.marca || '').localeCompare(b.marca || '', 'es', { sensitivity: 'base' })
    );
  }, [data.almacen]);

  const materialesDisponibles = useMemo(() => {
    return materiales.filter((m) => (Number(m.existencia) || 0) > 0);
  }, [materiales]);

  const recetas = useMemo(() => {
    return data.recetas || [];
  }, [data.recetas]);

  const recetasAgotadosMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getRecetaAgotados>>();
    recetas.forEach((rec) => {
      map.set(rec.id, getRecetaAgotados(rec, materiales, recetas));
    });
    return map;
  }, [recetas, materiales]);

  const recetasConAgotados = useMemo(() => {
    return recetas
      .map((rec) => ({
        receta: rec,
        agotados: recetasAgotadosMap.get(rec.id) || [],
      }))
      .filter((entry) => entry.agotados.length > 0);
  }, [recetas, recetasAgotadosMap]);

  const filteredRecetas = useMemo(() => {
    if (!searchReceta.trim()) return recetas;
    const q = searchReceta.toLowerCase();
    return recetas.filter((r) => r.nombre.toLowerCase().includes(q));
  }, [recetas, searchReceta]);

  const handleOpenEdit = (receta: Receta) => {
    setEditingReceta(receta);
  };

  const handleSaveReceta = (payload: Omit<Receta, 'id'>) => {
    if (editingReceta) {
      updateReceta(editingReceta.id, payload);
      setEditingReceta(null);
    } else {
      addReceta(payload);
      setIsNewRecetaOpen(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Action Bar */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setIsNewRecetaOpen(true)}
          className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Agregar Receta</span>
        </button>
      </div>

      {/* Out-of-Stock Alert Banner */}
      {recetasConAgotados.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-lg p-3 shadow-2xs space-y-2">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0 text-xs">
              <div className="font-bold text-rose-900">
                Materiales agotados en {recetasConAgotados.length} receta(s) — Actualizar producto y costo
              </div>
              <p className="text-[11px] text-rose-800 mt-0.5">
                Cuando un material llega a 0 en Almacén, el costo calculado de la receta queda desactualizado. Cambia el producto agotado por otro disponible para recalcular el precio real.
              </p>
            </div>
          </div>

          <div className="divide-y divide-rose-200/70 bg-white/90 border border-rose-200 rounded-md">
            {recetasConAgotados.map(({ receta, agotados }) => (
              <div
                key={receta.id}
                className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold text-gray-900">{receta.nombre}:</span>{' '}
                  <span className="text-rose-700 font-medium">
                    {agotados.map((a) => a.materialNombre).join(', ')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenEdit(receta)}
                  className="px-2.5 py-1 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Cambiar material</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search and Counts Filter Bar */}
      <div className="bg-white border border-gray-200 rounded-lg p-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-2 text-gray-400" />
          <input
            type="text"
            placeholder="Buscar receta..."
            value={searchReceta}
            onChange={(e) => setSearchReceta(e.target.value)}
            className="w-56 h-7 pl-8 pr-2 text-xs border border-gray-300 rounded bg-white text-gray-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
          />
        </div>
        <div className="text-xs text-gray-500">
          Total: <strong className="text-gray-900">{filteredRecetas.length}</strong> receta(s) creada(s)
        </div>
      </div>

      {/* Recipes Table */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                <th className="py-2 px-3 w-10 text-center">No.</th>
                <th className="py-2 px-3">Nombre de la Receta</th>
                <th className="py-2 px-3">Ingredientes Incluidos</th>
                <th className="py-2 px-3 text-center">Rendimiento</th>
                <th className="py-2 px-3 text-right">Costo Total Lote</th>
                <th className="py-2 px-3 text-right">Costo / Sugerido</th>
                <th className="py-2 px-3 text-center w-28">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredRecetas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-gray-500">
                    <BookOpen className="w-7 h-7 text-gray-300 mx-auto mb-1.5" />
                    <p className="text-xs">No hay recetas registradas todavía.</p>
                    <button
                      type="button"
                      onClick={() => setIsNewRecetaOpen(true)}
                      className="mt-2 text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Agregar primera receta
                    </button>
                  </td>
                </tr>
              ) : (
                filteredRecetas.map((rec, index) => {
                  const resumenIngredientes = rec.ingredientes
                    .map((i) => {
                      const mat =
                        i.tipo !== 'receta' ? materiales.find((m) => m.id === i.materialId) : undefined;
                      const label =
                        mat?.marca && !i.materialNombre.includes(mat.marca)
                          ? `${i.materialNombre} — ${mat.marca}`
                          : i.materialNombre;
                      return `${label} (${i.cantidad} ${i.unidadMedida})`;
                    })
                    .join(', ');

                  const rinde = rec.unidadesRinde || 100;
                  const cUnit = rec.costoUnitario || (rinde > 0 ? rec.costoTotal / rinde : 0);
                  const pSug = rec.precioSugeridoUnitario || cUnit * 1.3;
                  const recAgotados = recetasAgotadosMap.get(rec.id) || [];
                  const hasAgotado = recAgotados.length > 0;

                  return (
                    <tr
                      key={rec.id}
                      className={`transition-colors ${
                        hasAgotado ? 'bg-rose-50/85 hover:bg-rose-100/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2 px-3 text-center text-gray-400 font-mono text-[11px]">
                        {index + 1}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`font-bold block ${
                            hasAgotado ? 'text-rose-950' : 'text-gray-900'
                          }`}
                        >
                          {rec.nombre}
                        </span>
                        {(rec.notas || rec.observaciones) && (
                          <span className="text-[11px] text-gray-500 italic block">
                            {rec.notas || rec.observaciones}
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-gray-700">
                        <div className="truncate max-w-xs" title={resumenIngredientes}>
                          {resumenIngredientes}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-center font-medium text-gray-800">
                        {rinde} u.
                      </td>
                      <td className="py-2 px-3 text-right font-black text-amber-950">
                        {formatNumber(rec.costoTotal)}
                      </td>
                      <td className="py-2 px-3 text-right">
                        <div className="font-semibold text-gray-700 font-mono">
                          {formatNumber(cUnit)}
                        </div>
                        <div className="text-[10px] font-bold text-rose-600 font-mono">
                          {formatNumber(pSug)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingReceta(rec)}
                            className="p-1 text-gray-500 hover:text-amber-700 rounded transition-colors cursor-pointer"
                            title="Ver detalles de receta"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(rec)}
                            className="p-1 text-gray-500 hover:text-emerald-700 rounded transition-colors cursor-pointer"
                            title="Editar receta"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingRecetaId(rec.id)}
                            className="p-1 text-gray-400 hover:text-rose-600 rounded transition-colors cursor-pointer"
                            title="Eliminar receta"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* DETAIL MODAL */}
      {viewingReceta && (
        <RecipeDetailModal
          receta={viewingReceta}
          onClose={() => setViewingReceta(null)}
          onOpenEdit={(r) => {
            setViewingReceta(null);
            handleOpenEdit(r);
          }}
          almacen={data.almacen || []}
          recetas={recetas}
          materiales={materiales}
          recetasAgotadosMap={recetasAgotadosMap}
          updateReceta={updateReceta}
        />
      )}

      {/* EDIT / CREATE MODAL */}
      {(isNewRecetaOpen || editingReceta) && (
        <RecipeEditModal
          isOpen={isNewRecetaOpen || !!editingReceta}
          onClose={() => {
            setIsNewRecetaOpen(false);
            setEditingReceta(null);
          }}
          editingRecetaId={editingReceta ? editingReceta.id : null}
          initialReceta={editingReceta}
          materiales={materiales}
          materialesDisponibles={materialesDisponibles}
          recetas={recetas}
          recetasAgotadosMap={recetasAgotadosMap}
          onSave={handleSaveReceta}
        />
      )}

      {/* DELETE CONFIRM MODAL */}
      <ConfirmModal
        isOpen={!!deletingRecetaId}
        title="Eliminar Receta"
        message="¿Estás seguro de que deseas eliminar esta receta?"
        onConfirm={() => {
          if (deletingRecetaId) {
            deleteReceta(deletingRecetaId);
            setDeletingRecetaId(null);
          }
        }}
        onCancel={() => setDeletingRecetaId(null)}
      />
    </div>
  );
};
