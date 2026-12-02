import React from 'react';
import { formatNumber } from '../../lib/calculations';
import { ProductCostProfile } from '../../lib/financialAnalysis';
import { formatOptionalNumber, statusBadgeClass } from './studyFormatters';

interface StudyCosteoTabProps {
  profiles: ProductCostProfile[];
  manualOverrides: Record<string, string>;
  onManualOverrideChange: (producto: string, val: string) => void;
  selectedProfile: ProductCostProfile | null;
  onSelectProfile: (profile: ProductCostProfile | null) => void;
}

export const StudyCosteoTab: React.FC<StudyCosteoTabProps> = ({
  profiles,
  manualOverrides,
  onManualOverrideChange,
  selectedProfile,
  onSelectProfile,
}) => {
  return (
    <div className="space-y-4">
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden shadow-2xs">
        <div className="px-3 py-2 bg-slate-100 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-xs text-gray-800">
            Costeo Unitario Real desde Recetas y Almacén (con simulador temporal para productos sin receta)
          </span>
          <span className="text-[11px] text-gray-500">
            Los valores simulados aquí solo se usan en esta pantalla de estudio y no modifican la base oficial.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                <th className="py-2 px-3">Producto</th>
                <th className="py-2 px-3">Receta Vinculada</th>
                <th className="py-2 px-3 text-center">Estado</th>
                <th className="py-2 px-3 text-right">Mat. Unitario</th>
                <th className="py-2 px-3 text-right">Adic. Receta</th>
                <th className="py-2 px-3 text-right">Pago Trab.</th>
                <th className="py-2 px-3 text-right">Precio Venta</th>
                <th className="py-2 px-3 text-right">Gan. Prevista Oficial</th>
                <th className="py-2 px-3 text-right">Gan. Bruta Estudio / u</th>
                <th className="py-2 px-3 text-center">Simular Mat. / u</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {profiles.map((p) => (
                <tr key={p.producto} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-bold text-gray-900">
                    <div>{p.producto}</div>
                    <div className="text-[10px] font-normal text-gray-500">
                      {p.motivosEstado[0] || 'Costo verificado'}
                    </div>
                  </td>
                  <td className="py-2 px-3 text-gray-700">
                    {p.recetaVinculada ? (
                      <button
                        type="button"
                        onClick={() => onSelectProfile(p)}
                        className="text-amber-800 hover:underline font-semibold text-left cursor-pointer"
                      >
                        {p.recetaVinculada.recetaNombre} ({p.recetaVinculada.unidadesRinde} u.)
                      </button>
                    ) : (
                      <span className="text-gray-400 italic">Sin receta</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-center">
                    <span
                      title={p.motivosEstado.join(' • ')}
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadgeClass(p.estadoCosteo)}`}
                    >
                      {p.estadoCosteo}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-semibold text-gray-900">
                    {formatOptionalNumber(p.costoMaterialesUnitario, '—')}
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-gray-600">
                    {formatOptionalNumber(p.costoAdicionalRecetaUnitario, '—')}
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-gray-700">
                    {formatNumber(p.pagoTrabajador)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold text-emerald-800">
                    {formatNumber(p.precioVigente)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono text-emerald-700">
                    {formatNumber(p.gananciaPrevistaActual)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-bold">
                    {p.gananciaBrutaUnitariaEstudio !== null ? (
                      <span
                        className={
                          p.gananciaBrutaUnitariaEstudio >= 0 ? 'text-emerald-900' : 'text-rose-700'
                        }
                      >
                        {formatNumber(p.gananciaBrutaUnitariaEstudio)}
                        {p.margenBrutoUnitarioPct !== null && p.producto !== 'Masas'
                          ? ` (${p.margenBrutoUnitarioPct.toFixed(1)}%)`
                          : ''}
                      </span>
                    ) : (
                      <span className="text-gray-400">Pendiente</span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-center">
                    {p.producto !== 'Masas' ? (
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="Opcional"
                        value={manualOverrides[p.producto] || ''}
                        onChange={(e) => onManualOverrideChange(p.producto, e.target.value)}
                        className="w-24 h-7 px-2 text-right font-mono text-xs border border-gray-300 rounded bg-white focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                      />
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedProfile && selectedProfile.recetaVinculada && (
        <div className="bg-white border border-amber-300 rounded-lg p-3.5 space-y-3 shadow-2xs">
          <div className="flex items-center justify-between border-b border-amber-200 pb-2">
            <div>
              <h4 className="font-bold text-xs text-gray-900">
                Desglose vivo en Almacén — {selectedProfile.recetaVinculada.recetaNombre}
              </h4>
              <p className="text-[11px] text-gray-500">
                Rinde: {selectedProfile.recetaVinculada.unidadesRinde} u. | Costo materiales lote:{' '}
                {formatNumber(selectedProfile.recetaVinculada.costoIngredientesReal)} | Adicional (+
                {selectedProfile.recetaVinculada.porcentajeAdicional}%):{' '}
                {formatNumber(selectedProfile.recetaVinculada.costoAdicional)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectProfile(null)}
              className="px-2.5 py-1 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded cursor-pointer"
            >
              Cerrar detalle
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-gray-200 text-gray-600 font-semibold">
                  <th className="py-1.5 px-2.5">Ingrediente</th>
                  <th className="py-1.5 px-2.5 text-right">Cantidad</th>
                  <th className="py-1.5 px-2.5 text-right">Stock Almacén</th>
                  <th className="py-1.5 px-2.5 text-right">Costo Guardado</th>
                  <th className="py-1.5 px-2.5 text-right">Costo Vivo Almacén</th>
                  <th className="py-1.5 px-2.5 text-center">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {selectedProfile.recetaVinculada.ingredientes.map((ing) => (
                  <tr key={ing.ingredienteId} className="hover:bg-slate-50">
                    <td className="py-1.5 px-2.5 font-medium text-gray-900">
                      <div>{ing.nombre}</div>
                      {ing.observacion && (
                        <div className="text-[10px] text-amber-800">{ing.observacion}</div>
                      )}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono">
                      {ing.cantidad} {ing.unidadMedida}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono">
                      {ing.tipo === 'receta' ? 'Sub-receta' : formatNumber(ing.existenciaActual)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono text-gray-500">
                      {formatNumber(ing.costoPorcionGuardado)}
                    </td>
                    <td className="py-1.5 px-2.5 text-right font-mono font-bold text-gray-900">
                      {formatNumber(ing.costoPorcionAlmacen)}
                    </td>
                    <td className="py-1.5 px-2.5 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${statusBadgeClass(ing.estado)}`}
                      >
                        {ing.estado}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
