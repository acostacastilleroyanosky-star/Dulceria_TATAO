import React from 'react';
import { BookOpen } from 'lucide-react';
import {
  formatAuditTimestamp,
  formatDate,
  formatNumber,
  getUserDisplayName,
  isActiveRecord,
} from '../../lib/calculations';
import { evaluateRecipeCost } from '../../lib/financialAnalysis';
import { GastoItem, ProduccionLote, Receta } from '../../types';

export interface ViewingLoteDetails {
  linkedGasto: GastoItem | undefined;
  pagoUnit: number;
  salarioCalculado: number;
  matchedRecipe: Receta | null;
  recipeEval: ReturnType<typeof evaluateRecipeCost> | null;
  batchFactor: number;
  mermaNum: number;
  cantidadNeta: number;
}

interface ProductionDetailModalProps {
  lote: ProduccionLote | null;
  details: ViewingLoteDetails | null;
  onClose: () => void;
}

export const ProductionDetailModal: React.FC<ProductionDetailModalProps> = ({
  lote,
  details,
  onClose,
}) => {
  if (!lote || !details) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/50 backdrop-blur-xs">
      <div className="bg-white rounded-lg shadow-xl max-w-xl w-full p-4 space-y-3 animate-in fade-in duration-150 max-h-[90vh] overflow-y-auto text-xs">
        <div className="flex items-center justify-between border-b border-gray-100 pb-2">
          <div>
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
              <span>Detalle de Lote — {lote.producto}</span>
              {!isActiveRecord(lote) && (
                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                  Anulado
                </span>
              )}
            </h3>
            <p className="text-[11px] text-gray-500 font-mono mt-0.5">
              ID: {lote.id} | Fecha: {formatDate(lote.fecha)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-sm"
          >
            ✕
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="p-2 bg-slate-50 border border-gray-200 rounded">
            <span className="text-[10px] text-gray-500 block">Producción Bruta</span>
            <span className="font-black text-sm text-gray-900 font-mono">
              {lote.cantidad}
            </span>
          </div>
          <div className="p-2 bg-slate-50 border border-gray-200 rounded">
            <span className="text-[10px] text-gray-500 block">Merma</span>
            <span className="font-bold text-sm text-amber-800 font-mono">
              {details.mermaNum}
            </span>
          </div>
          <div className="p-2 bg-emerald-50 border border-emerald-200 rounded">
            <span className="text-[10px] text-emerald-700 block">Producción Neta</span>
            <span className="font-black text-sm text-emerald-900 font-mono">
              {details.cantidadNeta}
            </span>
          </div>
          <div className="p-2 bg-amber-50 border border-amber-200 rounded">
            <span className="text-[10px] text-amber-800 block">Valor Oficial Reg.</span>
            <span className="font-black text-sm text-amber-950 font-mono">
              {formatNumber(lote.costo)}
            </span>
          </div>
        </div>

        <div className="p-2.5 bg-slate-50 border border-gray-200 rounded space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-gray-700">Mano de obra del lote:</span>
            <span className="font-bold text-gray-900 font-mono">
              {formatNumber(details.salarioCalculado)}
            </span>
          </div>
          <div className="text-[11px] text-gray-500">
            {details.linkedGasto ? (
              <>
                Gasto vinculado: <span className="font-mono">{details.linkedGasto.id}</span> ({details.linkedGasto.concepto} · {details.linkedGasto.estadoRegistro || 'Activo'})
              </>
            ) : (
              <>Tarifa por unidad: {formatNumber(details.pagoUnit)} (sin gasto directo enlazado)</>
            )}
          </div>
        </div>

        <div className="border border-gray-200 rounded overflow-hidden">
          <div className="px-2.5 py-1.5 bg-slate-50 border-b border-gray-200 flex items-center justify-between">
            <span className="font-bold text-gray-800 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-amber-600" />
              <span>
                Receta de Referencia:{' '}
                {details.matchedRecipe ? details.matchedRecipe.nombre : 'Sin receta vinculada'}
              </span>
            </span>
            {details.recipeEval && (
              <span className="text-[10px] text-gray-500">
                Rinde base: {details.recipeEval.unidadesRinde} u. · Estado: <strong>{details.recipeEval.estadoCosteo}</strong>
              </span>
            )}
          </div>
          {details.recipeEval ? (
            <div className="overflow-x-auto max-h-52">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-slate-50 border-b border-gray-200 text-gray-600">
                  <tr>
                    <th className="py-1.5 px-2.5">Ingrediente / Material</th>
                    <th className="py-1.5 px-2.5 text-right">Consumo Est. Lote</th>
                    <th className="py-1.5 px-2.5 text-right">Costo Est. Lote</th>
                    <th className="py-1.5 px-2.5 text-right">Stock Actual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {details.recipeEval.ingredientes.map((ing) => (
                    <tr key={ing.ingredienteId} className="hover:bg-slate-50">
                      <td className="py-1.5 px-2.5 font-medium text-gray-900">{ing.nombre}</td>
                      <td className="py-1.5 px-2.5 text-right font-mono text-gray-700">
                        {formatNumber(ing.cantidad * details.batchFactor)} {ing.unidadMedida}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono text-gray-900">
                        {formatNumber(ing.costoPorcionAlmacen * details.batchFactor)}
                      </td>
                      <td className="py-1.5 px-2.5 text-right font-mono text-gray-500">
                        {ing.tipo === 'receta' ? 'Sub-receta' : formatNumber(ing.existenciaActual)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-3 text-[11px] text-gray-500 italic">
              No existe una receta asociada a "{lote.producto}". Puedes crearla en Productos → Recetas para estimar consumo y costo real de materiales.
            </div>
          )}
          {details.recipeEval && (
            <div className="px-2.5 py-1.5 bg-amber-50/70 border-t border-amber-200 flex items-center justify-between text-[11px]">
              <span className="text-amber-900 font-medium">
                Costo estimado ingredientes del lote (informativo, no descuenta almacén):
              </span>
              <span className="font-bold font-mono text-amber-950">
                {formatNumber(details.recipeEval.costoIngredientesReal * details.batchFactor)}
              </span>
            </div>
          )}
        </div>

        <div className="p-2.5 bg-slate-50 border border-gray-200 rounded text-[11px] text-gray-600 space-y-0.5 font-mono">
          <div>
            <strong>Registrado por:</strong> {getUserDisplayName(lote.usuarioResponsable)} ({formatAuditTimestamp(lote.fechaRegistro, lote.fecha)})
          </div>
          {lote.modificadoPor && (
            <div>
              <strong>Última modificación:</strong> {getUserDisplayName(lote.modificadoPor)} ({formatAuditTimestamp(lote.fechaModificacion)})
            </div>
          )}
          {!isActiveRecord(lote) && (
            <div className="text-rose-700">
              <strong>Anulado por:</strong> {getUserDisplayName(lote.anuladoPor)} ({formatAuditTimestamp(lote.fechaAnulacion)}) — {lote.motivoAnulacion || 'Sin motivo'}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
