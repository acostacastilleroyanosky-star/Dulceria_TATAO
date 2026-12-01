import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AlmacenItem, Receta, IngredienteReceta } from '../../types';
import { formatNumber, calculatePortionCost } from '../../lib/calculations';
import { generateUniqueId } from '../../lib/dataIntegrity';
import { Search, Calculator, RefreshCw, ArrowRight } from 'lucide-react';

interface RecipeAddQtyMiniModalProps {
  isOpen: boolean;
  onClose: () => void;
  replacingIngredienteId: string | null;
  initialIngredient?: IngredienteReceta | null;
  materialesDisponibles: AlmacenItem[];
  recetas: Receta[];
  onAddPortion: (ing: IngredienteReceta) => void;
}

export const RecipeAddQtyMiniModal: React.FC<RecipeAddQtyMiniModalProps> = ({
  isOpen,
  onClose,
  replacingIngredienteId,
  initialIngredient,
  materialesDisponibles,
  recetas,
  onAddPortion,
}) => {
  const [activeMiniTab, setActiveMiniTab] = useState<'material' | 'receta'>('material');
  const [miniSearchMaterial, setMiniSearchMaterial] = useState<string>('');
  const [selectedMatForRecipe, setSelectedMatForRecipe] = useState<AlmacenItem | null>(null);
  const [selectedRecForRecipe, setSelectedRecForRecipe] = useState<Receta | null>(null);
  const [portionQtyInput, setPortionQtyInput] = useState<string>('');
  const [portionUnitInput, setPortionUnitInput] = useState<string>('g');
  const miniSearchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      miniSearchInputRef.current?.focus();
    }, 0);

    if (replacingIngredienteId && initialIngredient) {
      const isRecetaIng = initialIngredient.tipo === 'receta';
      setActiveMiniTab(isRecetaIng ? 'receta' : 'material');

      if (isRecetaIng) {
        setMiniSearchMaterial('');
        setSelectedMatForRecipe(null);
        setSelectedRecForRecipe(
          recetas.find((r) => r.id === initialIngredient.materialId) || recetas[0] || null
        );
        setPortionUnitInput('unidades');
      } else {
        const baseName = (initialIngredient.materialNombre || '').split(' — ')[0].trim();
        setMiniSearchMaterial(baseName);
        const q = baseName.toLowerCase();
        const availableMatch =
          materialesDisponibles.find(
            (m) =>
              m.id !== initialIngredient.materialId &&
              (m.producto || '').toLowerCase().includes(q)
          ) ||
          materialesDisponibles[0] ||
          null;
        setSelectedMatForRecipe(availableMatch);
        setSelectedRecForRecipe(null);
        setPortionUnitInput(initialIngredient.unidadMedida || 'g');
      }
      setPortionQtyInput(String(initialIngredient.cantidad || ''));
    } else {
      setActiveMiniTab('material');
      setMiniSearchMaterial('');
      setSelectedMatForRecipe(materialesDisponibles[0] || null);
      setSelectedRecForRecipe(null);
      setPortionQtyInput('');
      setPortionUnitInput('g');
    }

    return () => window.clearTimeout(timer);
  }, [isOpen, replacingIngredienteId, initialIngredient, materialesDisponibles, recetas]);

  const livePortionCost = useMemo(() => {
    if (activeMiniTab === 'material') {
      if (!selectedMatForRecipe) return 0;
      const qty = parseFloat(portionQtyInput);
      if (isNaN(qty) || qty <= 0) return 0;

      return calculatePortionCost(
        selectedMatForRecipe.precio,
        selectedMatForRecipe.contenidoTotal || 1,
        selectedMatForRecipe.unidad,
        qty,
        portionUnitInput
      );
    } else {
      if (!selectedRecForRecipe) return 0;
      const qty = parseFloat(portionQtyInput);
      if (isNaN(qty) || qty <= 0) return 0;
      const costPerUnit =
        selectedRecForRecipe.costoTotal / (selectedRecForRecipe.unidadesRinde || 100);
      return qty * costPerUnit;
    }
  }, [activeMiniTab, selectedMatForRecipe, selectedRecForRecipe, portionQtyInput, portionUnitInput]);

  if (!isOpen) return null;

  const handleSelectMaterial = (mat: AlmacenItem) => {
    setSelectedMatForRecipe(mat);
    if (!replacingIngredienteId) {
      setPortionQtyInput('');
      setPortionUnitInput('g');
    }
  };

  const handleSubmit = () => {
    if (activeMiniTab === 'material') {
      if (!selectedMatForRecipe) return;
      const qty = parseFloat(portionQtyInput);
      if (isNaN(qty) || qty <= 0) return;

      const matDisplayName = selectedMatForRecipe.marca
        ? `${selectedMatForRecipe.producto} — ${selectedMatForRecipe.marca}`
        : selectedMatForRecipe.producto;

      onAddPortion({
        id: replacingIngredienteId || generateUniqueId('ing'),
        materialId: selectedMatForRecipe.id,
        materialNombre: matDisplayName,
        cantidad: qty,
        unidadMedida: portionUnitInput,
        costoPorcion: livePortionCost,
        tipo: 'material',
      });
    } else {
      if (!selectedRecForRecipe) return;
      const qty = parseFloat(portionQtyInput);
      if (isNaN(qty) || qty <= 0) return;

      onAddPortion({
        id: replacingIngredienteId || generateUniqueId('ing'),
        materialId: selectedRecForRecipe.id,
        materialNombre: selectedRecForRecipe.nombre,
        cantidad: qty,
        unidadMedida: 'unidades',
        costoPorcion: livePortionCost,
        tipo: 'receta',
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-2 sm:p-3 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-lg shadow-2xl max-w-md w-full p-4 space-y-3 text-xs max-h-[calc(100dvh-1.5rem)] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <h4 className="font-bold text-sm text-gray-900 flex items-center gap-1.5">
            {replacingIngredienteId ? (
              <RefreshCw className="w-4 h-4 text-rose-600" />
            ) : (
              <Calculator className="w-4 h-4 text-amber-600" />
            )}
            <span>
              {replacingIngredienteId
                ? 'Cambiar Material en la Receta'
                : 'Seleccionar Material y Porción'}
            </span>
          </h4>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Selector de material o receta con buscador y pestañas */}
        <div className="space-y-2">
          <div className="flex bg-gray-100 rounded-lg p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setActiveMiniTab('material');
                setSelectedMatForRecipe(materialesDisponibles[0] || null);
                setSelectedRecForRecipe(null);
                setPortionUnitInput('g');
                setPortionQtyInput('');
              }}
              className={`flex-1 py-1 rounded cursor-pointer ${
                activeMiniTab === 'material' ? 'bg-white shadow text-amber-900' : 'text-gray-500'
              }`}
            >
              Materiales
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveMiniTab('receta');
                setSelectedRecForRecipe(recetas[0] || null);
                setSelectedMatForRecipe(null);
                setPortionUnitInput('unidades');
                setPortionQtyInput('');
              }}
              className={`flex-1 py-1 rounded cursor-pointer ${
                activeMiniTab === 'receta' ? 'bg-white shadow text-amber-900' : 'text-gray-500'
              }`}
            >
              Recetas
            </button>
          </div>

          <label className="font-semibold text-gray-700 block">
            1. Selecciona {activeMiniTab === 'material' ? 'el material' : 'la receta'}:
          </label>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2 top-2 text-gray-400" />
            <input
              ref={miniSearchInputRef}
              type="text"
              autoFocus
              placeholder={
                activeMiniTab === 'material'
                  ? 'Buscar por nombre o marca...'
                  : 'Buscar receta...'
              }
              value={miniSearchMaterial}
              onChange={(e) => setMiniSearchMaterial(e.target.value)}
              className="w-full h-7 pl-7 pr-2 text-xs border border-gray-300 rounded focus:ring-1 focus:ring-amber-500"
            />
          </div>

          <div className="border border-gray-200 rounded max-h-36 overflow-y-auto divide-y divide-gray-100 bg-slate-50/50">
            {(() => {
              const filteredMiniItems = (
                activeMiniTab === 'material' ? materialesDisponibles : recetas
              ).filter((m) => {
                if (!miniSearchMaterial.trim()) return true;
                const q = miniSearchMaterial.trim().toLowerCase();
                if (activeMiniTab === 'material') {
                  const mat = m as AlmacenItem;
                  const combined = `${mat.producto || ''} ${mat.marca || ''}`.toLowerCase();
                  return combined.includes(q);
                }
                return ((m as Receta).nombre || '').toLowerCase().includes(q);
              });

              if (filteredMiniItems.length === 0) {
                return (
                  <div className="p-3 text-center text-[11px] text-gray-500">
                    {activeMiniTab === 'material'
                      ? 'No hay materiales disponibles con existencia en Almacén.'
                      : 'No se encontraron recetas.'}
                  </div>
                );
              }

              return filteredMiniItems.map((item) => {
                const isSelected =
                  activeMiniTab === 'material'
                    ? selectedMatForRecipe?.id === item.id
                    : selectedRecForRecipe?.id === item.id;
                const matItem = activeMiniTab === 'material' ? (item as AlmacenItem) : null;
                const itemTitle = matItem ? matItem.producto : (item as Receta).nombre;
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (activeMiniTab === 'material') {
                        handleSelectMaterial(item as AlmacenItem);
                      } else {
                        setSelectedRecForRecipe(item as Receta);
                        setPortionUnitInput('unidades');
                        if (!replacingIngredienteId) setPortionQtyInput('');
                      }
                    }}
                    className={`p-2 flex items-center justify-between cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-amber-100/70 border-l-4 border-amber-600'
                        : 'hover:bg-white'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-gray-900">{itemTitle}</span>
                        {matItem?.marca && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-800 border border-slate-300/70">
                            {matItem.marca}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-gray-500">
                        {matItem
                          ? `Existencia: ${formatNumber(matItem.existencia)} ${matItem.unidad}`
                          : `Costo: ${formatNumber((item as Receta).costoTotal)} — Rendimiento: ${
                              (item as Receta).unidadesRinde || 100
                            } u.`}
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`w-6 h-6 shrink-0 rounded flex items-center justify-center font-bold text-xs ${
                        isSelected
                          ? 'bg-amber-600 text-white'
                          : 'bg-white border border-gray-300 text-gray-700 hover:bg-amber-50 hover:text-amber-700'
                      }`}
                    >
                      +
                    </button>
                  </div>
                );
              });
            })()}
          </div>
        </div>

        {/* Configurar cantidad a usar en la receta */}
        {(activeMiniTab === 'material' ? selectedMatForRecipe : selectedRecForRecipe) && (
          <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg space-y-2.5">
            <div className="font-bold text-gray-900 text-xs flex items-center justify-between gap-2">
              <span>
                Seleccionado:{' '}
                {activeMiniTab === 'material'
                  ? `${selectedMatForRecipe?.producto || ''}${
                      selectedMatForRecipe?.marca ? ` — ${selectedMatForRecipe.marca}` : ''
                    }`
                  : selectedRecForRecipe?.nombre}
              </span>
              {activeMiniTab === 'material' &&
                selectedMatForRecipe &&
                (Number(selectedMatForRecipe.existencia) || 0) <= 0 && (
                  <span className="text-[10px] font-bold text-rose-700 uppercase shrink-0">
                    Agotado en almacén
                  </span>
                )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="font-semibold text-gray-700 block mb-1">
                  Cantidad a usar <span className="text-rose-500">*</span>:
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  required
                  placeholder="Ej. 5"
                  value={portionQtyInput}
                  onChange={(e) => setPortionQtyInput(e.target.value)}
                  className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500 bg-white"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">
                  Unidad de medida:
                </label>
                {activeMiniTab === 'material' ? (
                  <select
                    value={portionUnitInput}
                    onChange={(e) => setPortionUnitInput(e.target.value)}
                    className="w-full h-8 px-2 border border-gray-300 rounded focus:ring-1 focus:ring-amber-500 bg-white"
                  >
                    {selectedMatForRecipe?.unidad?.toLowerCase() === 'kg' ? (
                      <>
                        <option value="g">g (gramos)</option>
                        <option value="Kg">Kg</option>
                        <option value="lb">lb (libras)</option>
                      </>
                    ) : selectedMatForRecipe?.unidad?.toLowerCase() === 'g' ? (
                      <>
                        <option value="g">g (gramos)</option>
                        <option value="Kg">Kg</option>
                      </>
                    ) : selectedMatForRecipe?.unidad?.toLowerCase() === 'lb' ||
                      selectedMatForRecipe?.unidad?.toLowerCase() === 'lbs' ||
                      selectedMatForRecipe?.unidad?.toLowerCase() === 'libra' ||
                      selectedMatForRecipe?.unidad?.toLowerCase() === 'libras' ? (
                      <>
                        <option value="g">g (gramos)</option>
                        <option value="lb">lb (libras)</option>
                        <option value="Kg">Kg</option>
                      </>
                    ) : selectedMatForRecipe?.unidad?.toLowerCase() === 'l' ||
                      selectedMatForRecipe?.unidad?.toLowerCase() === 'litro' ||
                      selectedMatForRecipe?.unidad?.toLowerCase() === 'litros' ? (
                      <>
                        <option value="g">g (gramos)</option>
                        <option value="ml">ml (mililitros)</option>
                        <option value="L">L (litros)</option>
                      </>
                    ) : selectedMatForRecipe?.unidad?.toLowerCase() === 'ml' ? (
                      <>
                        <option value="g">g (gramos)</option>
                        <option value="ml">ml (mililitros)</option>
                        <option value="L">L (litros)</option>
                      </>
                    ) : (
                      <>
                        <option value="g">g (gramos)</option>
                        {selectedMatForRecipe?.unidad && (
                          <option value={selectedMatForRecipe.unidad}>
                            {selectedMatForRecipe.unidad}
                          </option>
                        )}
                        <option value="Unidades">Unidades</option>
                      </>
                    )}
                  </select>
                ) : (
                  <div className="w-full h-8 px-2 border border-gray-300 rounded bg-gray-100 flex items-center text-gray-600">
                    Unidades
                  </div>
                )}
              </div>
            </div>

            {/* Importe proporcional calculado en tiempo real */}
            <div className="pt-2 border-t border-amber-200 flex items-center justify-between text-xs">
              <span className="text-gray-600 font-medium">
                Importe de la porción añadida:
              </span>
              <span className="font-black text-amber-950 text-sm font-mono">
                {formatNumber(livePortionCost)}
              </span>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={
              (activeMiniTab === 'material' ? !selectedMatForRecipe : !selectedRecForRecipe) ||
              !portionQtyInput ||
              parseFloat(portionQtyInput) <= 0
            }
            onClick={handleSubmit}
            className="px-4 py-1.5 font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-40 rounded flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
          >
            <span>
              {replacingIngredienteId ? 'Reemplazar en la receta' : 'Añadir cantidad a la receta'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
