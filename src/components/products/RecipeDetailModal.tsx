import React, { useMemo } from 'react';
import { Receta, AlmacenItem, IngredienteReceta } from '../../types';
import { formatNumber, getRecetaAgotados } from '../../lib/calculations';
import { evaluateRecipeCost } from '../../lib/financialAnalysis';
import { BookOpen, AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';

interface RecipeDetailModalProps {
  receta: Receta;
  onClose: () => void;
  onOpenEdit: (receta: Receta) => void;
  almacen: AlmacenItem[];
  recetas: Receta[];
  materiales: AlmacenItem[];
  recetasAgotadosMap: Map<string, ReturnType<typeof getRecetaAgotados>>;
  updateReceta: (id: string, patch: Partial<Receta>) => void;
}

export const RecipeDetailModal: React.FC<RecipeDetailModalProps> = ({
  receta,
  onClose,
  onOpenEdit,
  almacen,
  recetas,
  materiales,
  recetasAgotadosMap,
  updateReceta,
}) => {
  const evalCost = useMemo(() => {
    return evaluateRecipeCost(receta, almacen || [], recetas);
  }, [receta, almacen, recetas]);

  const savedTotal = receta.costoTotal || 0;
  const liveTotal = evalCost ? evalCost.costoTotalLote : savedTotal;
  const hasCostDrift = evalCost ? Math.abs(liveTotal - savedTotal) > 0.01 : false;

  const handleSyncRecetaWithLiveCosts = () => {
    if (!evalCost) return;
    const updatedIngredients: IngredienteReceta[] = receta.ingredientes.map((ing) => {
      const matched = evalCost.ingredientes.find((ev) => ev.ingredienteId === ing.id);
      return matched
        ? { ...ing, costoPorcion: Number(matched.costoPorcionAlmacen.toFixed(4)) }
        : ing;
    });
    const payload = {
      nombre: receta.nombre,
      ingredientes: updatedIngredients,
      costoIngredientes: Number(evalCost.costoIngredientesReal.toFixed(4)),
      unidadesRinde: evalCost.unidadesRinde,
      porcentajeAdicionalCostos: evalCost.porcentajeAdicional,
      porcentajeBeneficioEsperado: evalCost.porcentajeBeneficio,
      costoTotal: Number(evalCost.costoTotalLote.toFixed(4)),
      costoUnitario: Number(evalCost.costoUnitarioTotal.toFixed(4)),
      precioSugeridoUnitario: Number(evalCost.precioSugeridoUnitario.toFixed(4)),
      observaciones: receta.observaciones,
      notas: receta.notas,
    };
    updateReceta(receta.id, payload);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-lg shadow-xl max-w-xl w-full p-4 space-y-3 text-xs max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-600" />
              <span>{receta.nombre}</span>
            </h3>
            {evalCost && (
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                  evalCost.estadoCosteo === 'Real'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                    : evalCost.estadoCosteo === 'Estimado'
                    ? 'bg-amber-100 text-amber-900 border-amber-300'
                    : 'bg-rose-100 text-rose-800 border-rose-300'
                }`}
              >
                Costo {evalCost.estadoCosteo}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-sm cursor-pointer"
          >
            ✕
          </button>
        </div>

        {evalCost && evalCost.estadoCosteo !== 'Real' && evalCost.motivosEstado.length > 0 && (
          <div className="p-2 bg-amber-50 border border-amber-200 rounded text-[11px] text-amber-900">
            <span className="font-bold block">Observación de costeo ({evalCost.estadoCosteo}):</span>
            <span>{evalCost.motivosEstado.join(' · ')}</span>
          </div>
        )}

        {(receta.notas || receta.observaciones) && (
          <p className="text-gray-700 italic bg-amber-50/50 p-2.5 rounded-lg border border-amber-200">
            <span className="font-bold text-amber-900 not-italic block text-[11px] mb-0.5">Notas:</span>
            {receta.notas || receta.observaciones}
          </p>
        )}

        {(recetasAgotadosMap.get(receta.id)?.length || 0) > 0 && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-[11px] text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-rose-900 block">
                Esta receta tiene materiales agotados en Almacén
              </span>
              <span>
                Cambia el producto agotado por otro disponible para actualizar el costo y precio sugerido.
              </span>
            </div>
          </div>
        )}

        <div className="border border-gray-200 rounded overflow-hidden">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-gray-200 text-gray-600">
              <tr>
                <th className="py-1.5 px-2.5">Material</th>
                <th className="py-1.5 px-2.5 text-right">Porción</th>
                <th className="py-1.5 px-2.5 text-right">Guardado</th>
                <th className="py-1.5 px-2.5 text-right">Vivo Almacén</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {receta.ingredientes.map((ing, i) => {
                const mat = ing.tipo !== 'receta' ? materiales.find((m) => m.id === ing.materialId) : undefined;
                const subRec = ing.tipo === 'receta' ? recetas.find((r) => r.id === ing.materialId) : undefined;
                const ingEval = evalCost?.ingredientes.find((ev) => ev.ingredienteId === ing.id);
                const isIngAgotado = ing.tipo === 'receta'
                  ? !subRec || (recetasAgotadosMap.get(subRec.id)?.length || 0) > 0
                  : !mat || (Number(mat.existencia) || 0) <= 0;
                const ingLabel =
                  mat?.marca && !ing.materialNombre.includes(mat.marca)
                    ? `${ing.materialNombre} — ${mat.marca}`
                    : ing.materialNombre;
                const liveCost = ingEval ? ingEval.costoPorcionAlmacen : ing.costoPorcion;
                const differs = Math.abs(liveCost - ing.costoPorcion) > 0.01;
                return (
                  <tr key={i} className={isIngAgotado ? 'bg-rose-50/80' : 'hover:bg-slate-50'}>
                    <td className="py-2 px-2.5 font-medium text-gray-900">
                      <div>{ingLabel}</div>
                      {isIngAgotado && (
                        <span className="text-[10px] font-bold text-rose-700 block">
                          Agotado — requiere cambio
                        </span>
                      )}
                      {ingEval?.observacion && !isIngAgotado && (
                        <span className="text-[10px] text-amber-800 block">
                          {ingEval.observacion}
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-2.5 text-right text-gray-700 whitespace-nowrap">
                      {ing.cantidad} {ing.unidadMedida}
                    </td>
                    <td className="py-2 px-2.5 text-right font-mono text-gray-500">
                      {formatNumber(ing.costoPorcion)}
                    </td>
                    <td
                      className={`py-2 px-2.5 text-right font-bold font-mono ${
                        differs ? 'text-amber-800' : 'text-gray-900'
                      }`}
                    >
                      {formatNumber(liveCost)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Resumen Financiero y de Rendimiento */}
        <div className="p-3 bg-amber-50/80 border border-amber-300 rounded-xl space-y-2 text-xs">
          <div className="flex justify-between items-center">
            <span className="text-gray-700">Costo Materiales Guardado:</span>
            <span className="font-bold text-gray-900 font-mono">
              {formatNumber(
                receta.costoIngredientes ||
                  receta.ingredientes.reduce((s, x) => s + x.costoPorcion, 0)
              )}
            </span>
          </div>

          {evalCost && (
            <div className="flex justify-between items-center">
              <span className="text-gray-700">Costo Materiales Vivo (Almacén hoy):</span>
              <span
                className={`font-bold font-mono ${
                  hasCostDrift ? 'text-amber-900' : 'text-emerald-800'
                }`}
              >
                {formatNumber(evalCost.costoIngredientesReal)}
              </span>
            </div>
          )}

          {Boolean(receta.porcentajeAdicionalCostos) && (
            <div className="flex justify-between items-center text-amber-900">
              <span>Adicional Costos (+{receta.porcentajeAdicionalCostos}%):</span>
              <span className="font-bold font-mono">
                +{formatNumber((receta.costoTotal || 0) - (receta.costoIngredientes || 0))}
              </span>
            </div>
          )}

          <div className="flex justify-between items-center pt-1 border-t border-amber-200 font-bold">
            <span className="text-amber-950">Costo Total del Lote (Guardado vs Vivo):</span>
            <span className="text-sm font-black text-amber-950 font-mono">
              {formatNumber(receta.costoTotal)}
              {hasCostDrift && evalCost ? ` → ${formatNumber(evalCost.costoTotalLote)}` : ''}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-amber-200">
            <div className="bg-white/90 p-2 rounded-lg border border-amber-200">
              <span className="text-[10px] text-gray-500 block">Rendimiento:</span>
              <span className="font-bold text-amber-950 font-mono">
                {receta.unidadesRinde || 100} unidades
              </span>
            </div>

            <div className="bg-white/90 p-2 rounded-lg border border-amber-200">
              <span className="text-[10px] text-gray-500 block">Costo Unitario (Guardado / Vivo):</span>
              <span className="font-bold text-amber-950 font-mono">
                {formatNumber(
                  receta.costoUnitario ||
                    (receta.costoTotal / (receta.unidadesRinde || 100))
                )}
                {hasCostDrift && evalCost ? ` / ${formatNumber(evalCost.costoUnitarioTotal)}` : ''}
              </span>
            </div>

            <div className="bg-emerald-50 p-2 rounded-lg border border-emerald-300">
              <span className="text-[10px] text-emerald-800 font-bold block">
                Valor de venta unitario:
              </span>
              <span className="font-black text-rose-600 font-mono text-sm">
                {formatNumber(
                  receta.precioSugeridoUnitario ||
                    (receta.costoUnitario ||
                      (receta.costoTotal / (receta.unidadesRinde || 100))) *
                      1.3
                )}
              </span>
            </div>

            <div className="bg-emerald-50 p-2 rounded-lg border border-emerald-300">
              <span className="text-[10px] text-emerald-800 font-bold block">
                Ingresos totales (utilidad):
              </span>
              <span className="font-bold text-emerald-950 font-mono">
                {formatNumber(
                  (receta.precioSugeridoUnitario || 0) - (receta.costoUnitario || 0)
                )}
              </span>
            </div>

            <div className="col-span-2 bg-emerald-100 p-2 rounded-lg border border-emerald-400">
              <span className="text-[10px] text-emerald-900 font-bold block">
                Ganancia total del lote:
              </span>
              <span className="font-black text-emerald-950 font-mono text-sm">
                {formatNumber(
                  ((receta.precioSugeridoUnitario || 0) - (receta.costoUnitario || 0)) *
                    (receta.unidadesRinde || 100)
                )}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-gray-100">
          {hasCostDrift && evalCost && (
            <button
              type="button"
              onClick={handleSyncRecetaWithLiveCosts}
              className="px-3 py-1.5 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Sincronizar receta con costos vivos</span>
            </button>
          )}
          {(recetasAgotadosMap.get(receta.id)?.length || 0) > 0 && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEdit(receta);
              }}
              className="px-3 py-1.5 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded inline-flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Cambiar material</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
