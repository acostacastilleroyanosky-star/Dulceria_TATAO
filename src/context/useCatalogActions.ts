import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { generateUniqueId } from '../lib/dataIntegrity';
import type {
  AlmacenItem,
  AppData,
  Cliente,
  MetaConfig,
  Producto,
  Receta,
} from '../types';
import {
  buildDiffDetails,
  type EnqueueSyncOpFn,
  type LogAuditoriaFn,
  type ShowToastFn,
} from './appContextTypes';

interface UseCatalogActionsParams {
  dataRef: MutableRefObject<AppData>;
  setData: Dispatch<SetStateAction<AppData>>;
  enqueueSyncOp: EnqueueSyncOpFn;
  logAuditoria: LogAuditoriaFn;
  showToast: ShowToastFn;
}

export function useCatalogActions({
  dataRef,
  setData,
  enqueueSyncOp,
  logAuditoria,
  showToast,
}: UseCatalogActionsParams) {
  const getActorEmail = () => 'Equipo local';

  // ----------------------------------------------------
  // ALMACÉN
  // ----------------------------------------------------
  const addAlmacenItem = (item: Omit<AlmacenItem, 'id' | 'codigo' | 'movimientos'>) => {
    const currentAlmacen = dataRef.current.almacen;
    const maxNum = currentAlmacen.reduce((max, a) => {
      const match = /^MP-(\d+)$/i.exec(a.codigo || '');
      const n = match ? parseInt(match[1], 10) : 0;
      return n > max ? n : max;
    }, currentAlmacen.length);
    const nextNum = maxNum + 1;
    const codigo = `MP-${String(nextNum).padStart(4, '0')}`;
    const newId = generateUniqueId('alm');

    const initialMovement = {
      id: generateUniqueId('mov'),
      fecha: item.fechaConteo,
      tipo: 'Entrada' as const,
      cantidad: item.existencia,
      saldoResultante: item.existencia,
      concepto: 'Inventario Inicial',
      comprobante: 'INICIAL',
    };

    const newItem: AlmacenItem = {
      ...item,
      id: newId,
      codigo,
      movimientos: [initialMovement],
    };

    setData((prev) => ({
      ...prev,
      almacen: [newItem, ...prev.almacen],
    }));

    enqueueSyncOp({
      label: `Nuevo material almacén: ${newItem.producto}`,
      targetPaths: [`almacen/${newItem.id}`],
      payload: { kind: 'entity_set', col: 'almacen', entity: newItem, isUpdate: false },
    });

    logAuditoria(
      'Creación',
      'Almacén',
      `Material creado: ${newItem.producto}${newItem.marca ? ` (${newItem.marca})` : ''}`,
      `Código: ${newItem.codigo} | Existencia inicial: ${newItem.existencia} ${newItem.unidad} | Precio: ${newItem.precio}`
    );
  };

  const updateAlmacenItem = (id: string, patch: Partial<AlmacenItem>) => {
    const target = dataRef.current.almacen.find((a) => a.id === id);
    if (!target) return;

    const actor = getActorEmail();
    const nowIso = new Date().toISOString();
    const todayIso = nowIso.slice(0, 10);
    let nextMovimientos = patch.movimientos ?? target.movimientos ?? [];

    if (
      patch.existencia !== undefined &&
      Math.abs(patch.existencia - target.existencia) > 0.0001 &&
      (!patch.movimientos || patch.movimientos.length === (target.movimientos || []).length)
    ) {
      const delta = Number((patch.existencia - target.existencia).toFixed(4));
      const adjMov = {
        id: generateUniqueId('mov'),
        fecha: patch.fechaConteo || todayIso,
        tipo: (delta > 0 ? 'Entrada' : 'Salida') as 'Entrada' | 'Salida',
        cantidad: Math.abs(delta),
        saldoResultante: patch.existencia,
        concepto: `Ajuste directo por edición (${target.existencia} -> ${patch.existencia})`,
        comprobante: 'AJUSTE-EDIT',
        fechaRegistro: nowIso,
        usuarioResponsable: actor,
      };
      nextMovimientos = [adjMov, ...nextMovimientos];
    }

    const updated: AlmacenItem = {
      ...target,
      ...patch,
      movimientos: nextMovimientos,
    };

    setData((prev) => ({
      ...prev,
      almacen: prev.almacen.map((a) => (a.id === id ? updated : a)),
    }));
    enqueueSyncOp({
      label: `Editar material almacén: ${updated.producto}`,
      targetPaths: [`almacen/${updated.id}`],
      checkConflictPaths: [`almacen/${updated.id}`],
      payload: { kind: 'entity_set', col: 'almacen', entity: updated, isUpdate: true },
    });

    const diffStr = buildDiffDetails([
      ['Producto', target.producto, updated.producto],
      ['Marca', target.marca || '', updated.marca || ''],
      ['Existencia', target.existencia, updated.existencia],
      ['StockMínimo', target.stockMinimo ?? '—', updated.stockMinimo ?? '—'],
      ['Precio', target.precio, updated.precio],
    ]);
    logAuditoria(
      'Modificación',
      'Almacén',
      `Material actualizado: ${updated.producto}`,
      diffStr || `Código: ${updated.codigo}`
    );
  };

  const deleteAlmacenItem = (id: string) => {
    const target = dataRef.current.almacen.find((a) => a.id === id);
    setData((prev) => ({
      ...prev,
      almacen: prev.almacen.filter((a) => a.id !== id),
    }));
    enqueueSyncOp({
      label: `Eliminar material almacén: ${target?.producto || id}`,
      targetPaths: [`almacen/${id}`],
      checkConflictPaths: [`almacen/${id}`],
      payload: { kind: 'entity_delete', col: 'almacen', entityId: id },
    });

    if (target) {
      logAuditoria(
        'Eliminación',
        'Almacén',
        `Material eliminado: ${target.producto}${target.marca ? ` (${target.marca})` : ''}`,
        `Código: ${target.codigo} | Existencia al eliminar: ${target.existencia} ${target.unidad}`
      );
    }
  };

  const addMovimientoAlmacen = (
    itemId: string,
    tipo: 'Entrada' | 'Salida',
    cantidad: number,
    concepto: string,
    comprobante = '',
    fecha?: string,
    options?: { allowExcessAdjustment?: boolean; justificacion?: string }
  ): { ok: boolean; message?: string } => {
    const item = dataRef.current.almacen.find((a) => a.id === itemId);
    if (!item) {
      return { ok: false, message: 'No se encontró la materia prima en Almacén.' };
    }
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      return { ok: false, message: 'La cantidad del movimiento debe ser mayor que cero.' };
    }

    const movFecha = fecha || new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();

    if (tipo === 'Salida' && cantidad > item.existencia + 1e-9) {
      const cleanJustificacion = (options?.justificacion || '').trim();
      if (!options?.allowExcessAdjustment || !cleanJustificacion) {
        const msg = `Salida rechazada: intentas retirar ${cantidad} ${item.unidad} de "${item.producto}", pero solo hay ${item.existencia} ${item.unidad}. Autoriza el ajuste con justificación escrita para continuar.`;
        showToast('error', msg, 5000);
        return { ok: false, message: msg };
      }

      const faltante = Number((cantidad - item.existencia).toFixed(4));
      const adjustmentMov = {
        id: generateUniqueId('mov'),
        fecha: movFecha,
        tipo: 'Entrada' as const,
        cantidad: faltante,
        saldoResultante: cantidad,
        concepto: `Ajuste previo autorizado: ${cleanJustificacion}`,
        comprobante: comprobante || 'AJUSTE-AUT',
        fechaRegistro: nowIso,
        usuarioResponsable: actor,
      };
      const salidaMov = {
        id: generateUniqueId('mov'),
        fecha: movFecha,
        tipo: 'Salida' as const,
        cantidad,
        saldoResultante: 0,
        concepto: `${concepto} [Exceso autorizado: ${cleanJustificacion}]`,
        comprobante,
        fechaRegistro: nowIso,
        usuarioResponsable: actor,
      };

      const updatedItem: AlmacenItem = {
        ...item,
        existencia: 0,
        movimientos: [salidaMov, adjustmentMov, ...item.movimientos],
      };

      setData((prev) => ({
        ...prev,
        almacen: prev.almacen.map((a) => (a.id === itemId ? updatedItem : a)),
      }));
      enqueueSyncOp({
        label: `Salida con ajuste autorizado (${item.producto}): ${cantidad}`,
        targetPaths: [`almacen/${updatedItem.id}`],
        checkConflictPaths: [`almacen/${updatedItem.id}`],
        payload: { kind: 'entity_set', col: 'almacen', entity: updatedItem, isUpdate: true },
      });

      logAuditoria(
        'Modificación',
        'Almacén',
        `Salida con ajuste autorizado en ${item.producto}: ${cantidad} ${item.unidad}`,
        `Existencia previa: ${item.existencia} -> 0 | Faltante regularizado: +${faltante} | Justificación: ${cleanJustificacion}`
      );
      return { ok: true };
    }

    const newStock =
      tipo === 'Entrada'
        ? Number((item.existencia + cantidad).toFixed(4))
        : Math.max(0, Number((item.existencia - cantidad).toFixed(4)));

    const newMov = {
      id: generateUniqueId('mov'),
      fecha: movFecha,
      tipo,
      cantidad,
      saldoResultante: newStock,
      concepto,
      comprobante,
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
    };

    const updatedItem: AlmacenItem = {
      ...item,
      existencia: newStock,
      movimientos: [newMov, ...item.movimientos],
    };

    setData((prev) => ({
      ...prev,
      almacen: prev.almacen.map((a) => (a.id === itemId ? updatedItem : a)),
    }));
    enqueueSyncOp({
      label: `${tipo} almacén (${item.producto}): ${cantidad}`,
      targetPaths: [`almacen/${updatedItem.id}`],
      checkConflictPaths: [`almacen/${updatedItem.id}`],
      payload: { kind: 'entity_set', col: 'almacen', entity: updatedItem, isUpdate: true },
    });

    logAuditoria(
      'Modificación',
      'Almacén',
      `${tipo} de ${item.producto}: ${cantidad} ${item.unidad}`,
      `Existencia: ${item.existencia} -> ${newStock} | Concepto: ${concepto}`
    );
    return { ok: true };
  };

  const revertirMovimientoAlmacen = (itemId: string, movId: string) => {
    const item = dataRef.current.almacen.find((a) => a.id === itemId);
    if (!item) return;
    const targetMov = item.movimientos.find((m) => m.id === movId);
    if (!targetMov) return;

    const newStock =
      targetMov.tipo === 'Entrada'
        ? Math.max(0, Number((item.existencia - targetMov.cantidad).toFixed(4)))
        : Number((item.existencia + targetMov.cantidad).toFixed(4));

    const updatedItem: AlmacenItem = {
      ...item,
      existencia: newStock,
      movimientos: item.movimientos.filter((m) => m.id !== movId),
    };

    setData((prev) => ({
      ...prev,
      almacen: prev.almacen.map((a) => (a.id === itemId ? updatedItem : a)),
    }));
    enqueueSyncOp({
      label: `Revertir movimiento almacén: ${item.producto}`,
      targetPaths: [`almacen/${updatedItem.id}`],
      checkConflictPaths: [`almacen/${updatedItem.id}`],
      payload: { kind: 'entity_set', col: 'almacen', entity: updatedItem, isUpdate: true },
    });

    logAuditoria(
      'Anulación',
      'Almacén',
      `Movimiento revertido en ${item.producto}: ${targetMov.tipo} ${targetMov.cantidad} ${item.unidad}`,
      `Existencia: ${item.existencia} -> ${newStock} | Concepto original: ${targetMov.concepto}`
    );
  };

  // ----------------------------------------------------
  // CLIENTES
  // ----------------------------------------------------
  const addCliente = (cli: Omit<Cliente, 'id'>) => {
    const newId = generateUniqueId('cli');
    const cleanNombre = cli.nombre === 'Mostrador / Público general' ? 'Otros' : cli.nombre;
    const newCliente: Cliente = {
      ...cli,
      nombre: cleanNombre,
      id: newId,
    };
    setData((prev) => ({
      ...prev,
      clientes: [...prev.clientes, newCliente],
    }));
    enqueueSyncOp({
      label: `Nuevo cliente: ${newCliente.nombre}`,
      targetPaths: [`clientes/${newCliente.id}`],
      payload: { kind: 'entity_set', col: 'clientes', entity: newCliente, isUpdate: false },
    });
    logAuditoria(
      'Creación',
      'Clientes',
      `Cliente registrado: ${newCliente.nombre}`,
      `Tel: ${newCliente.telefono || '—'}`
    );
  };

  const updateCliente = (id: string, patch: Partial<Cliente>) => {
    const current = dataRef.current;
    const target = current.clientes.find((c) => c.id === id);
    if (!target) return;

    const oldName = target.nombre;
    const nextRawName = patch.nombre ?? oldName ?? '';
    const cleanNewName = nextRawName === 'Mostrador / Público general' ? 'Otros' : nextRawName;
    const updatedCli: Cliente = { ...target, ...patch, nombre: cleanNewName };

    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const shouldRenameRefs = Boolean(oldName && cleanNewName && oldName !== cleanNewName);
    const affectedVentas = shouldRenameRefs
      ? current.ventas
          .filter((v) => v.cliente === oldName)
          .map((v) => ({ ...v, cliente: cleanNewName, modificadoPor: actor, fechaModificacion: nowIso }))
      : [];
    const affectedFacturas = shouldRenameRefs
      ? (current.facturas || [])
          .filter((f) => f.cliente === oldName)
          .map((f) => ({ ...f, cliente: cleanNewName, modificadoPor: actor, fechaModificacion: nowIso }))
      : [];

    setData((prev) => ({
      ...prev,
      clientes: prev.clientes.map((c) => (c.id === id ? updatedCli : c)),
      ventas: shouldRenameRefs
        ? prev.ventas.map((v) =>
            v.cliente === oldName
              ? { ...v, cliente: cleanNewName, modificadoPor: actor, fechaModificacion: nowIso }
              : v
          )
        : prev.ventas,
      facturas: shouldRenameRefs
        ? (prev.facturas || []).map((f) =>
            f.cliente === oldName
              ? { ...f, cliente: cleanNewName, modificadoPor: actor, fechaModificacion: nowIso }
              : f
          )
        : prev.facturas,
    }));

    enqueueSyncOp({
      label: `Editar cliente: ${updatedCli.nombre}`,
      targetPaths: [
        `clientes/${updatedCli.id}`,
        ...affectedVentas.map((v) => `ventas/${v.id}`),
        ...affectedFacturas.map((f) => `facturas/${f.id}`),
      ],
      checkConflictPaths: [`clientes/${updatedCli.id}`],
      payload: {
        kind: 'cliente_save_refs',
        cliente: updatedCli,
        updatedVentas: affectedVentas,
        updatedFacturas: affectedFacturas,
      },
    });

    const diffStr = buildDiffDetails([
      ['Nombre', target.nombre, updatedCli.nombre],
      ['Teléfono', target.telefono, updatedCli.telefono],
      ['CI', target.ci || '', updatedCli.ci || ''],
      ['Dirección', target.direccion || '', updatedCli.direccion || ''],
    ]);
    logAuditoria(
      'Modificación',
      'Clientes',
      `Cliente modificado: ${updatedCli.nombre}`,
      diffStr || (shouldRenameRefs ? `Refs actualizadas: ${affectedVentas.length} ventas, ${affectedFacturas.length} facturas` : undefined)
    );
  };

  const deleteCliente = (id: string) => {
    const target = dataRef.current.clientes.find((c) => c.id === id);
    setData((prev) => ({
      ...prev,
      clientes: prev.clientes.filter((c) => c.id !== id),
    }));
    enqueueSyncOp({
      label: `Eliminar cliente: ${target?.nombre || id}`,
      targetPaths: [`clientes/${id}`],
      checkConflictPaths: [`clientes/${id}`],
      payload: { kind: 'entity_delete', col: 'clientes', entityId: id },
    });
    if (target) {
      logAuditoria('Eliminación', 'Clientes', `Cliente eliminado: ${target.nombre}`, `ID: ${id}`);
    }
  };

  // ----------------------------------------------------
  // PRODUCTOS & PRECIOS
  // ----------------------------------------------------
  const addProducto = (prod: {
    nombre: string;
    precioVenta: number;
    fechaInicio: string;
    vigenteHasta?: string | null;
    activo?: boolean;
  }) => {
    const newId = generateUniqueId('prod');
    const newProd: Producto = {
      id: newId,
      nombre: prod.nombre,
      costoUnitario: null,
      precioVigente: prod.precioVenta,
      activo: prod.activo !== false,
      historicoPrecios: [
        {
          precio: prod.precioVenta,
          desde: prod.fechaInicio,
          hasta: prod.vigenteHasta || null,
        },
      ],
    };
    setData((prev) => ({
      ...prev,
      productos: [...prev.productos, newProd],
    }));
    enqueueSyncOp({
      label: `Nuevo producto: ${newProd.nombre}`,
      targetPaths: [`productos/${newProd.id}`],
      payload: { kind: 'entity_set', col: 'productos', entity: newProd, isUpdate: false },
    });
    logAuditoria(
      'Creación',
      'Productos y Precios',
      `Producto creado: ${newProd.nombre}`,
      `Precio vigente: ${newProd.precioVigente} | Activo: ${newProd.activo ? 'Sí' : 'No'}`
    );
  };

  const updateProductoActivo = (id: string, activo: boolean) => {
    const target = dataRef.current.productos.find((p) => p.id === id);
    if (!target) return;
    const updated = { ...target, activo };
    setData((prev) => ({
      ...prev,
      productos: prev.productos.map((p) => (p.id === id ? updated : p)),
    }));
    enqueueSyncOp({
      label: `${activo ? 'Activar' : 'Desactivar'} producto: ${updated.nombre}`,
      targetPaths: [`productos/${updated.id}`],
      checkConflictPaths: [`productos/${updated.id}`],
      payload: { kind: 'entity_set', col: 'productos', entity: updated, isUpdate: true },
    });
    logAuditoria(
      'Modificación',
      'Productos y Precios',
      `Estado de producto actualizado: ${updated.nombre}`,
      buildDiffDetails([['Activo', target.activo !== false, activo]])
    );
  };

  const updatePrecioProducto = (
    id: string,
    nuevoPrecio: number,
    fechaInicio: string,
    vigenteHasta: string | null = null
  ) => {
    const prod = dataRef.current.productos.find((p) => p.id === id);
    if (!prod) return;

    const startDate = new Date(fechaInicio + 'T12:00:00');
    startDate.setDate(startDate.getDate() - 1);
    const y = startDate.getFullYear();
    const m = String(startDate.getMonth() + 1).padStart(2, '0');
    const d = String(startDate.getDate()).padStart(2, '0');
    const dayBefore = `${y}-${m}-${d}`;

    const updatedHistory = prod.historicoPrecios.map((h) =>
      h.hasta === null ? { ...h, hasta: dayBefore } : h
    );
    updatedHistory.push({
      precio: nuevoPrecio,
      desde: fechaInicio,
      hasta: vigenteHasta || null,
    });

    const updatedProd: Producto = {
      ...prod,
      precioVigente: nuevoPrecio,
      historicoPrecios: updatedHistory,
    };

    setData((prev) => ({
      ...prev,
      productos: prev.productos.map((p) => (p.id === id ? updatedProd : p)),
    }));
    enqueueSyncOp({
      label: `Actualizar precio ${updatedProd.nombre} -> ${nuevoPrecio}`,
      targetPaths: [`productos/${updatedProd.id}`],
      checkConflictPaths: [`productos/${updatedProd.id}`],
      payload: { kind: 'entity_set', col: 'productos', entity: updatedProd, isUpdate: true },
    });
    logAuditoria(
      'Modificación',
      'Productos y Precios',
      `Precio de venta actualizado: ${updatedProd.nombre}`,
      `Precio: ${prod.precioVigente} -> ${nuevoPrecio} | Vigencia desde: ${fechaInicio}`
    );
  };

  const updateCostoUnitario = (id: string, costoUnitario: number | null) => {
    const target = dataRef.current.productos.find((p) => p.id === id);
    if (!target) return;
    const updated = { ...target, costoUnitario };
    setData((prev) => ({
      ...prev,
      productos: prev.productos.map((p) => (p.id === id ? updated : p)),
    }));
    enqueueSyncOp({
      label: `Actualizar costo unitario: ${updated.nombre}`,
      targetPaths: [`productos/${updated.id}`],
      checkConflictPaths: [`productos/${updated.id}`],
      payload: { kind: 'entity_set', col: 'productos', entity: updated, isUpdate: true },
    });
    logAuditoria(
      'Modificación',
      'Productos y Precios',
      `Costo unitario actualizado: ${updated.nombre}`,
      buildDiffDetails([['CostoUnitario', target.costoUnitario ?? 'N/D', costoUnitario ?? 'N/D']])
    );
  };

  const updateParametrosProducto = (
    productoNombre: string,
    pagoTrabajador: number,
    gananciaUnidad: number,
    desde: string
  ) => {
    const current = dataRef.current;
    const prevPago = current.meta.pagoPorDulceTrabajador?.[productoNombre] ?? 0;
    const newPagos = {
      ...current.meta.pagoPorDulceTrabajador,
      [productoNombre]: pagoTrabajador,
    };
    const existingGanancias = current.meta.gananciaPorUnidad || [];
    const newGananciaEntry = {
      producto: productoNombre,
      desde,
      valor: productoNombre === 'Masas' ? 0 : gananciaUnidad,
    };
    const newMeta: MetaConfig = {
      ...current.meta,
      pagoPorDulceTrabajador: newPagos,
      gananciaPorUnidad: [...existingGanancias, newGananciaEntry],
    };

    setData((prev) => ({
      ...prev,
      meta: newMeta,
    }));
    enqueueSyncOp({
      label: `Actualizar parámetros de ${productoNombre}`,
      targetPaths: ['config/meta'],
      checkConflictPaths: ['config/meta'],
      payload: { kind: 'config_meta_save', meta: newMeta },
    });
    logAuditoria(
      'Modificación',
      'Precios y Parámetros',
      `Parámetros económicos actualizados: ${productoNombre}`,
      `Pago trabajador: ${prevPago} -> ${pagoTrabajador} | Ganancia unidad desde ${desde}: ${newGananciaEntry.valor}`
    );
  };

  // ----------------------------------------------------
  // SUBMENÚ 2: RECETAS
  // ----------------------------------------------------
  const addReceta = (rec: Omit<Receta, 'id'>) => {
    const newId = generateUniqueId('rec');
    const newRec: Receta = {
      ...rec,
      id: newId,
      fechaCreacion: new Date().toISOString(),
    };
    setData((prev) => ({
      ...prev,
      recetas: [newRec, ...(prev.recetas || [])],
    }));
    enqueueSyncOp({
      label: `Nueva receta: ${newRec.nombre}`,
      targetPaths: [`recetas/${newRec.id}`],
      payload: { kind: 'entity_set', col: 'recetas', entity: newRec, isUpdate: false },
    });
    logAuditoria(
      'Creación',
      'Recetas',
      `Receta creada: ${newRec.nombre}`,
      `Ingredientes: ${newRec.ingredientes.length} | Rinde: ${newRec.unidadesRinde || 0} u. | Costo total: ${newRec.costoTotal}`
    );
  };

  const updateReceta = (id: string, patch: Partial<Receta>) => {
    const target = (dataRef.current.recetas || []).find((r) => r.id === id);
    if (!target) return;
    const updated = { ...target, ...patch };
    setData((prev) => ({
      ...prev,
      recetas: (prev.recetas || []).map((r) => (r.id === id ? updated : r)),
    }));
    enqueueSyncOp({
      label: `Editar receta: ${updated.nombre}`,
      targetPaths: [`recetas/${updated.id}`],
      checkConflictPaths: [`recetas/${updated.id}`],
      payload: { kind: 'entity_set', col: 'recetas', entity: updated, isUpdate: true },
    });

    const diffStr = buildDiffDetails([
      ['Nombre', target.nombre, updated.nombre],
      ['Rinde', target.unidadesRinde ?? 0, updated.unidadesRinde ?? 0],
      ['CostoTotal', target.costoTotal, updated.costoTotal],
      ['CostoUnitario', target.costoUnitario ?? 0, updated.costoUnitario ?? 0],
      ['Ingredientes', target.ingredientes.length, updated.ingredientes.length],
    ]);
    logAuditoria(
      'Modificación',
      'Recetas',
      `Receta actualizada: ${updated.nombre}`,
      diffStr || `ID: ${updated.id}`
    );
  };

  const deleteReceta = (id: string) => {
    const target = (dataRef.current.recetas || []).find((r) => r.id === id);
    setData((prev) => ({
      ...prev,
      recetas: (prev.recetas || []).filter((r) => r.id !== id),
    }));
    enqueueSyncOp({
      label: `Eliminar receta: ${target?.nombre || id}`,
      targetPaths: [`recetas/${id}`],
      checkConflictPaths: [`recetas/${id}`],
      payload: { kind: 'entity_delete', col: 'recetas', entityId: id },
    });
    if (target) {
      logAuditoria('Eliminación', 'Recetas', `Receta eliminada: ${target.nombre}`, `ID: ${id}`);
    }
  };

  return {
    addAlmacenItem,
    updateAlmacenItem,
    deleteAlmacenItem,
    addMovimientoAlmacen,
    revertirMovimientoAlmacen,
    addCliente,
    updateCliente,
    deleteCliente,
    addProducto,
    updateProductoActivo,
    updatePrecioProducto,
    updateCostoUnitario,
    updateParametrosProducto,
    addReceta,
    updateReceta,
    deleteReceta,
  };
}
