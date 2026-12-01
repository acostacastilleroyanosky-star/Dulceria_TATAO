import React, { useState, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { formatNumber } from '../lib/calculations';
import { AlmacenItem } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { useEscToClose } from '../hooks/useEscToClose';
import { Plus } from 'lucide-react';
import { getItemPresentacionFactor } from './warehouse/warehouseUtils';
import { WarehouseTable } from './warehouse/WarehouseTable';
import { WarehouseItemModal } from './warehouse/WarehouseItemModal';
import { WarehouseMovementModal } from './warehouse/WarehouseMovementModal';
import { WarehouseKardexModal } from './warehouse/WarehouseKardexModal';

// Coordinador modular de Almacén: gestión de existencias, kardex y alertas de stockMinimo
export const WarehouseView: React.FC = () => {
  const {
    data,
    currentUserRole,
    addAlmacenItem,
    updateAlmacenItem,
    deleteAlmacenItem,
    addMovimientoAlmacen,
    revertirMovimientoAlmacen,
  } = useApp();

  // Create & Edit item modal state
  const [isItemModalOpen, setIsItemModalOpen] = useState<boolean>(false);
  const [itemModalSelected, setItemModalSelected] = useState<AlmacenItem | null>(null);

  // Quick movement modal (+ Entrada / − Salida)
  const [movementModal, setMovementModal] = useState<{
    item: AlmacenItem;
    tipo: 'Entrada' | 'Salida';
  } | null>(null);

  // Tarjeta de Estiba modal
  const [kardexItem, setKardexItem] = useState<AlmacenItem | null>(null);

  // Delete confirmation
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEscToClose(() => {
    if (movementModal) setMovementModal(null);
    else if (kardexItem) setKardexItem(null);
    else if (isItemModalOpen) setIsItemModalOpen(false);
  });

  // Keep active kardex item synced with store data
  const activeKardexItem = kardexItem
    ? data.almacen.find((a) => a.id === kardexItem.id) || null
    : null;

  // Productos de almacén ordenados alfabéticamente
  const sortedAlmacen = useMemo(() => {
    return [...data.almacen].sort(
      (a, b) =>
        (a.producto || '').localeCompare(b.producto || '', 'es', { sensitivity: 'base' }) ||
        (a.marca || '').localeCompare(b.marca || '', 'es', { sensitivity: 'base' })
    );
  }, [data.almacen]);

  // Importe total de todo el almacén (suma de (existencia / factorPresentacion) * precio)
  const totalImporteAlmacen = useMemo(() => {
    return data.almacen.reduce((sum, item) => {
      const existencia = Number(item.existencia) || 0;
      const precio = Number(item.precio) || 0;
      const factor = getItemPresentacionFactor(item);
      return sum + (existencia / factor) * precio;
    }, 0);
  }, [data.almacen]);

  // Modal open handlers
  const handleOpenAdd = () => {
    setItemModalSelected(null);
    setIsItemModalOpen(true);
  };

  const handleOpenEdit = (item: AlmacenItem) => {
    setItemModalSelected(item);
    setIsItemModalOpen(true);
  };

  const handleOpenMovement = (item: AlmacenItem, tipo: 'Entrada' | 'Salida') => {
    setMovementModal({ item, tipo });
  };

  const handleOpenKardex = (item: AlmacenItem) => {
    setKardexItem(item);
  };

  const handleDelete = (id: string) => {
    setDeletingId(id);
  };

  return (
    <div className="space-y-3 pb-2">
      {/* Action button bar with Total Warehouse Importe aligned left and Insertar Producto aligned right */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-md shadow-2xs">
          <span className="text-xs font-semibold text-amber-900">
            Importe Total en Almacén:
          </span>
          <span className="text-sm font-black text-emerald-800 font-mono">
            {formatNumber(totalImporteAlmacen)}
          </span>
        </div>

        <button
          type="button"
          onClick={handleOpenAdd}
          className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md flex items-center gap-1.5 shadow-xs transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Insertar Producto</span>
        </button>
      </div>

      {/* Main warehouse table */}
      <WarehouseTable
        items={sortedAlmacen}
        onOpenAdd={handleOpenAdd}
        onOpenEdit={handleOpenEdit}
        onOpenMovement={handleOpenMovement}
        onOpenKardex={handleOpenKardex}
        onDelete={handleDelete}
      />

      {/* Modal Insertar / Editar Producto */}
      <WarehouseItemModal
        isOpen={isItemModalOpen}
        onClose={() => setIsItemModalOpen(false)}
        item={itemModalSelected}
        onSaveNew={addAlmacenItem}
        onSaveEdit={updateAlmacenItem}
      />

      {/* Modal Registrar Movimiento (Entrada o Salida) */}
      <WarehouseMovementModal
        isOpen={Boolean(movementModal)}
        onClose={() => setMovementModal(null)}
        item={movementModal?.item || null}
        tipo={movementModal?.tipo || 'Entrada'}
        currentUserRole={currentUserRole}
        onConfirm={(cant, concepto, comprobante, fecha, options) => {
          if (!movementModal) return { ok: false, message: 'No hay material seleccionado.' };
          return addMovimientoAlmacen(
            movementModal.item.id,
            movementModal.tipo,
            cant,
            concepto,
            comprobante,
            fecha,
            options
          );
        }}
      />

      {/* Modal Tarjeta de Estiba (Kardex) */}
      <WarehouseKardexModal
        isOpen={Boolean(activeKardexItem)}
        onClose={() => setKardexItem(null)}
        item={activeKardexItem}
        onOpenMovement={handleOpenMovement}
        onRevertMovement={revertirMovimientoAlmacen}
      />

      {/* Delete confirmation modal */}
      <ConfirmModal
        isOpen={!!deletingId}
        title="Eliminar Materia Prima"
        message={(() => {
          const baseMsg =
            '¿Estás seguro de que deseas eliminar este producto de almacén junto con todo su historial de movimientos?';
          if (!deletingId) return baseMsg;
          const linkedRecipes = (data.recetas || []).filter((r) =>
            (r.ingredientes || []).some(
              (ing) => ing.tipo !== 'receta' && ing.materialId === deletingId
            )
          );
          if (linkedRecipes.length === 0) return baseMsg;
          return `${baseMsg} Atención: este material está referenciado en ${linkedRecipes.length} receta(s): ${linkedRecipes.map((r) => r.nombre).join(', ')}. Si lo eliminas, sus costos pasarán a estado Incompleto hasta actualizar las recetas.`;
        })()}
        onConfirm={() => {
          if (deletingId) {
            deleteAlmacenItem(deletingId);
            setDeletingId(null);
          }
        }}
        onCancel={() => setDeletingId(null)}
      />
    </div>
  );
};
