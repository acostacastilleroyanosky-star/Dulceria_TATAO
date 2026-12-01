import React, { useState, useMemo, useEffect } from 'react';
import { Receta, AlmacenItem, IngredienteReceta } from '../../types';
import { formatNumber, getRecetaAgotados } from '../../lib/calculations';
import { RecipeAddQtyMiniModal } from './RecipeAddQtyMiniModal';
import { Plus, RefreshCw, Trash2, Calculator, AlertTriangle } from 'lucide-react';

interface RecipeEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingRecetaId: string | null;
  initialReceta?: Receta | null;
  materiales: AlmacenItem[];
  materialesDisponibles: AlmacenItem[];
  recetas: Receta[];
  recetasAgotadosMap: Map<string, ReturnType<typeof getRecetaAgotados>>;
  onSave: (payload: {
    nombre: string;
    observaciones: string;
    notas: string;
    ingredientes: IngredienteReceta[];
    costoIngredientes: number;
    unidadesRinde: number;
    porcentajeAdicionalCostos: number;
    porcentajeBeneficioEsperado: number;
    costoTotal: number;
    costoUnitario: number;
    precioSugeridoUnitario: number;
  }) => void;
}

export const RecipeEditModal: React.FC<RecipeEditModalProps> = ({
  isOpen,
  onClose,
  editingRecetaId,
  initialReceta,
  materiales,
  materialesDisponibles,
  recetas,
  recetasAgotadosMap,
  onSave,
}) => {
  const [recetaNombre, setRecetaNombre] = useState<string>('');
  const [recetaNotas, setRecetaNotas] = useState<string>('');
  const [recetaUnidadesRinde, setRecetaUnidadesRinde] = useState<string>('100');
  const [recetaPorcentajeAdicional, setRecetaPorcentajeAdicional] = useState<string>('20');
  const [recetaPorcentajeBeneficio, setRecetaPorcentajeBeneficio] = useState<string>('30');
  const [recetaIngredientes, setRecetaIngredientes] = useState<IngredienteReceta[]>([]);

  // Mini-modal state
  const [isAddQtyMiniModalOpen, setIsAddQtyMiniModalOpen] = useState<boolean>(false);
  const [replacingIngredienteId, setReplacingIngredienteId] = useState<string | null>(null);
  const [selectedIngToReplace, setSelectedIngToReplace] = useState<IngredienteReceta | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    if (editingRecetaId && initialReceta) {
      setRecetaNombre(initialReceta.nombre);
      setRecetaNotas(initialReceta.notas || initialReceta.observaciones || '');
      setRecetaUnidadesRinde(String(initialReceta.unidadesRinde || 100));
      setRecetaPorcentajeAdicional(String(initialReceta.porcentajeAdicionalCostos ?? 20));
      setRecetaPorcentajeBeneficio(String(initialReceta.porcentajeBeneficioEsperado ?? 30));
      setRecetaIngredientes([...initialReceta.ingredientes]);
    } else {
      setRecetaNombre('');
      setRecetaNotas('');
      setRecetaUnidadesRinde('100');
      setRecetaPorcentajeAdicional('20');
      setRecetaPorcentajeBeneficio('30');
      setRecetaIngredientes([]);
    }
  }, [isOpen, editingRecetaId, initialReceta]);

  const recetaModalAgotados = useMemo(() => {
    return recetaIngredientes.filter((ing) => {
      if (ing.tipo === 'receta') {
        const sub = recetas.find((r) => r.id === ing.materialId);
        return !sub || (recetasAgotadosMap.get(sub.id)?.length || 0) > 0;
      }
      const mat = materiales.find((m) => m.id === ing.materialId);
      return !mat || (Number(mat.existencia) || 0) <= 0;
    });
  }, [recetaIngredientes, materiales, recetas, recetasAgotadosMap]);

  const handleOpenAddQty = () => {
    setReplacingIngredienteId(null);
    setSelectedIngToReplace(null);
    setIsAddQtyMiniModalOpen(true);
  };

  const handleOpenReplace = (ing: IngredienteReceta) => {
    setReplacingIngredienteId(ing.id);
    setSelectedIngToReplace(ing);
    setIsAddQtyMiniModalOpen(true);
  };

  const handleRemoveIngrediente = (id: string) => {
    setRecetaIngredientes((prev) => prev.filter((i) => i.id !== id));
  };

  const handleAddOrReplacePortion = (newIngrediente: IngredienteReceta) => {
    setRecetaIngredientes((prev) =>
      replacingIngredienteId
        ? prev.map((item) => (item.id === replacingIngredienteId ? newIngrediente : item))
        : [...prev, newIngrediente]
    );
    setReplacingIngredienteId(null);
    setSelectedIngToReplace(null);
  };

  // Cost calculations
  const costoIngredientes = useMemo(() => {
    return recetaIngredientes.reduce((sum, item) => sum + item.costoPorcion, 0);
  }, [recetaIngredientes]);

  const unidadesRindeNum = useMemo(() => {
    const val = parseFloat(recetaUnidadesRinde);
    return isNaN(val) || val <= 0 ? 0 : val;
  }, [recetaUnidadesRinde]);

  const pctAdicionalNum = useMemo(() => {
    const val = parseFloat(recetaPorcentajeAdicional);
    return isNaN(val) || val < 0 ? 0 : val;
  }, [recetaPorcentajeAdicional]);

  const pctBeneficioNum = useMemo(() => {
    const val = parseFloat(recetaPorcentajeBeneficio);
    return isNaN(val) || val < 0 ? 0 : val;
  }, [recetaPorcentajeBeneficio]);

  const costoAdicional = useMemo(() => {
    return costoIngredientes * (pctAdicionalNum / 100);
  }, [costoIngredientes, pctAdicionalNum]);

  const totalCostoReceta = useMemo(() => {
    return costoIngredientes + costoAdicional;
  }, [costoIngredientes, costoAdicional]);

  const costoUnitarioPorDulce = useMemo(() => {
    if (unidadesRindeNum <= 0) return 0;
    return totalCostoReceta / unidadesRindeNum;
  }, [totalCostoReceta, unidadesRindeNum]);

  const beneficioEsperadoPorDulce = useMemo(() => {
    return costoUnitarioPorDulce * (pctBeneficioNum / 100);
  }, [costoUnitarioPorDulce, pctBeneficioNum]);

  const precioSugeridoUnitario = useMemo(() => {
    return costoUnitarioPorDulce + beneficioEsperadoPorDulce;
  }, [costoUnitarioPorDulce, beneficioEsperadoPorDulce]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recetaNombre.trim() || recetaIngredientes.length === 0) return;

    onSave({
      nombre: recetaNombre.trim(),
      observaciones: recetaNotas.trim(),
      notas: recetaNotas.trim(),
      ingredientes: recetaIngredientes,
      costoIngredientes,
      unidadesRinde: unidadesRindeNum,
      porcentajeAdicionalCostos: pctAdicionalNum,
      porcentajeBeneficioEsperado: pctBeneficioNum,
      costoTotal: totalCostoReceta,
      costoUnitario: costoUnitarioPorDulce,
      precioSugeridoUnitario,
    });
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
        <div className="bg-white rounded-lg shadow-xl max-w-lg w-full flex flex-col max-h-[calc(100dvh-1.5rem)] overflow-hidden text-xs">
          <div className="shrink-0 flex items-center justify-between border-b border-gray-100 px-4 py-3 bg-white">
            <h3 className="font-bold text-sm text-gray-900">
              {editingRecetaId ? 'Editar Receta' : 'Agregar Receta'}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
            >
              ✕
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3.5">
              {/* 1. Nombre de la receta */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">
                  Nombre de la receta <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder="Ej. Masa de Conos, Panqué, Masarreal..."
                  value={recetaNombre}
                  onChange={(e) => setRecetaNombre(e.target.value)}
                  className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500 bg-white"
                />
              </div>

              {/* 2. Botón Añadir Cantidades */}
              <div>
                <button
                  type="button"
                  onClick={handleOpenAddQty}
                  className="w-full py-2 px-3 text-xs font-semibold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-md flex items-center justify-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-amber-800" />
                  <span>Añadir Cantidades (Seleccionar Materiales y Recetas)</span>
                </button>
              </div>

              {/* Contenedor de Ingredientes añadidos a la receta */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-gray-700">
                    Ingredientes añadidos a la receta ({recetaIngredientes.length}):
                  </span>
                  <span className="text-[11px] text-gray-500">
                    Calculados proporcionalmente por porción
                  </span>
                </div>

                {recetaModalAgotados.length > 0 && (
                  <div className="mb-2 p-2 bg-rose-50 border border-rose-200 rounded-md flex items-center gap-2 text-[11px] text-rose-800">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      Hay <strong>{recetaModalAgotados.length} material(es) agotado(s)</strong> en
                      esta receta. Pulsa <strong>Cambiar</strong> para elegir otro producto o marca
                      disponible y recalcular el costo real.
                    </span>
                  </div>
                )}

                <div className="border border-gray-200 rounded-md overflow-hidden bg-white max-h-44 overflow-y-auto">
                  {recetaIngredientes.length === 0 ? (
                    <div className="py-5 text-center text-gray-400">
                      <p className="text-xs">
                        Aún no has añadido ingredientes. Pulsa en{' '}
                        <strong className="text-amber-800">"Añadir Cantidades"</strong> para comenzar.
                      </p>
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 border-b border-gray-200 text-gray-600">
                        <tr>
                          <th className="py-1.5 px-2">Material</th>
                          <th className="py-1.5 px-2 text-right">Porción Usada</th>
                          <th className="py-1.5 px-2 text-right">Importe de la Porción</th>
                          <th className="py-1.5 px-2 w-24 text-center">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {recetaIngredientes.map((ing) => {
                          const mat =
                            ing.tipo !== 'receta'
                              ? materiales.find((m) => m.id === ing.materialId)
                              : undefined;
                          const subRec =
                            ing.tipo === 'receta'
                              ? recetas.find((r) => r.id === ing.materialId)
                              : undefined;
                          const isIngAgotado =
                            ing.tipo === 'receta'
                              ? !subRec || (recetasAgotadosMap.get(subRec.id)?.length || 0) > 0
                              : !mat || (Number(mat.existencia) || 0) <= 0;
                          const ingLabel =
                            mat?.marca && !ing.materialNombre.includes(mat.marca)
                              ? `${ing.materialNombre} — ${mat.marca}`
                              : ing.materialNombre;
                          return (
                            <tr
                              key={ing.id}
                              className={
                                isIngAgotado
                                  ? 'bg-rose-50/90 hover:bg-rose-100/70'
                                  : 'hover:bg-slate-50'
                              }
                            >
                              <td className="py-1.5 px-2 font-semibold text-gray-900">
                                <div>{ingLabel}</div>
                                {isIngAgotado && (
                                  <span className="text-[10px] font-bold text-rose-700 block">
                                    Agotado en Almacén — cambiar producto
                                  </span>
                                )}
                              </td>
                              <td className="py-1.5 px-2 text-right text-gray-700 font-medium">
                                {ing.cantidad} {ing.unidadMedida}
                              </td>
                              <td className="py-1.5 px-2 text-right font-bold text-amber-900">
                                {formatNumber(ing.costoPorcion)}
                              </td>
                              <td className="py-1.5 px-1 text-center">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReplace(ing)}
                                    className={`px-1.5 py-0.5 text-[10px] font-semibold rounded inline-flex items-center gap-0.5 transition-colors cursor-pointer ${
                                      isIngAgotado
                                        ? 'bg-rose-600 text-white hover:bg-rose-700'
                                        : 'bg-slate-100 text-slate-700 hover:bg-amber-100 hover:text-amber-900'
                                    }`}
                                    title="Cambiar material o porción"
                                  >
                                    <RefreshCw className="w-2.5 h-2.5" />
                                    <span>Cambiar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveIngrediente(ing.id)}
                                    className="p-1 text-gray-400 hover:text-rose-600 rounded cursor-pointer"
                                    title="Eliminar de la receta"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              {/* 3. RECUADRO ENMARCADO: Rendimiento, Costos y Beneficio */}
              <div className="border-2 border-amber-300 bg-amber-50/50 rounded-xl p-3.5 space-y-3 shadow-2xs">
                <div className="flex items-center gap-2 border-b border-amber-200/80 pb-2">
                  <Calculator className="w-4 h-4 text-amber-800" />
                  <span className="font-bold text-xs text-amber-950 uppercase tracking-wide">
                    Rendimiento, Costos Adicionales y Margen de Beneficio
                  </span>
                </div>

                <div>
                  <label className="font-semibold text-gray-800 block mb-1">
                    Unidades que rinde la receta <span className="text-rose-500">*</span>:
                  </label>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    required
                    placeholder="Ej. 100"
                    value={recetaUnidadesRinde}
                    onChange={(e) => setRecetaUnidadesRinde(e.target.value)}
                    className="w-full h-8 px-2 border border-amber-300 rounded focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 font-medium"
                  />
                  <p className="text-[10px] text-gray-500 mt-0.5">
                    Cantidad estimada de dulces o porciones terminadas por cada lote de esta receta.
                  </p>
                </div>

                <div>
                  <label className="font-semibold text-gray-800 block mb-1">
                    Porcentaje adicional sobre costos (mano de obra, agua, electricidad, etc):
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="Ej. 20"
                      value={recetaPorcentajeAdicional}
                      onChange={(e) => setRecetaPorcentajeAdicional(e.target.value)}
                      className="w-full h-8 pl-2 pr-8 border border-amber-300 rounded focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 font-medium"
                    />
                    <div className="absolute right-0 top-0 bottom-0 px-2.5 bg-amber-100 border-l border-amber-300 rounded-r flex items-center justify-center font-bold text-amber-900 select-none text-xs">
                      %
                    </div>
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-gray-800 block mb-1">
                    Porcentaje de beneficio esperado:
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      placeholder="Ej. 30"
                      value={recetaPorcentajeBeneficio}
                      onChange={(e) => setRecetaPorcentajeBeneficio(e.target.value)}
                      className="w-full h-8 pl-2 pr-8 border border-amber-300 rounded focus:ring-1 focus:ring-amber-500 bg-white text-gray-900 font-medium"
                    />
                    <div className="absolute right-0 top-0 bottom-0 px-2.5 bg-amber-100 border-l border-amber-300 rounded-r flex items-center justify-center font-bold text-amber-900 select-none text-xs">
                      %
                    </div>
                  </div>
                </div>

                {/* Desglose de Cálculos */}
                <div className="pt-2 border-t border-amber-200/90 space-y-2 text-xs">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    <div className="bg-white/80 p-2 rounded-lg border border-amber-200">
                      <span className="text-[10px] text-gray-500 block">Costo Ingredientes:</span>
                      <span className="font-bold text-gray-900 font-mono">
                        {formatNumber(costoIngredientes)}
                      </span>
                    </div>

                    <div className="bg-white/80 p-2 rounded-lg border border-amber-200">
                      <span className="text-[10px] text-gray-500 block">
                        Costo Adic. (+{pctAdicionalNum}%):
                      </span>
                      <span className="font-bold text-amber-900 font-mono">
                        +{formatNumber(costoAdicional)}
                      </span>
                    </div>

                    <div className="bg-white/80 p-2 rounded-lg border border-amber-200 col-span-2 sm:col-span-1">
                      <span className="text-[10px] text-gray-500 block">Costo Total Lote:</span>
                      <span className="font-black text-amber-950 font-mono">
                        {formatNumber(totalCostoReceta)}
                      </span>
                    </div>
                  </div>

                  {unidadesRindeNum > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                      <div className="bg-amber-100/70 p-2 rounded-lg border border-amber-300">
                        <span className="text-[10px] text-amber-900 font-medium block">
                          Costo Unitario por Dulce:
                        </span>
                        <span className="font-bold text-amber-950 font-mono text-sm">
                          {formatNumber(costoUnitarioPorDulce)}
                        </span>
                        <span className="text-[10px] text-gray-500 block">
                          ({unidadesRindeNum} unidades)
                        </span>
                      </div>

                      <div className="bg-amber-100/70 p-2 rounded-lg border border-amber-300">
                        <span className="text-[10px] text-amber-900 font-medium block">
                          Beneficio ({pctBeneficioNum}%):
                        </span>
                        <span className="font-bold text-amber-950 font-mono text-sm">
                          +{formatNumber(beneficioEsperadoPorDulce)}
                        </span>
                        <span className="text-[10px] text-gray-500 block">por dulce</span>
                      </div>

                      <div className="bg-emerald-50 p-2 rounded-lg border border-emerald-300">
                        <span className="text-[10px] text-emerald-800 font-bold block">
                          Precio Sugerido Venta:
                        </span>
                        <span className="font-black text-emerald-950 font-mono text-sm">
                          {formatNumber(precioSugeridoUnitario)}
                        </span>
                        <span className="text-[10px] text-emerald-700 block">por dulce</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* 4. Campo Notas */}
              <div>
                <label className="font-semibold text-gray-700 block mb-1">
                  Notas (opcional):
                </label>
                <textarea
                  rows={2}
                  placeholder="Ej. Dejar reposar la masa 20 minutos, hornear a 180°C..."
                  value={recetaNotas}
                  onChange={(e) => setRecetaNotas(e.target.value)}
                  className="w-full p-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500 bg-white"
                />
              </div>
            </div>

            <div className="shrink-0 flex justify-end gap-2 px-4 py-2.5 border-t border-gray-100 bg-slate-50">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 font-medium text-gray-700 bg-white border border-gray-300 hover:bg-gray-100 rounded cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={recetaIngredientes.length === 0}
                className="px-4 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 rounded transition-colors cursor-pointer"
              >
                {editingRecetaId ? 'Guardar Receta' : 'Crear Receta'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <RecipeAddQtyMiniModal
        isOpen={isAddQtyMiniModalOpen}
        onClose={() => {
          setIsAddQtyMiniModalOpen(false);
          setReplacingIngredienteId(null);
          setSelectedIngToReplace(null);
        }}
        replacingIngredienteId={replacingIngredienteId}
        initialIngredient={selectedIngToReplace}
        materialesDisponibles={materialesDisponibles}
        recetas={recetas}
        onAddPortion={handleAddOrReplacePortion}
      />
    </>
  );
};
