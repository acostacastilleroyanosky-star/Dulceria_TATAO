import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import {
  calculateReparto,
  getPagoPorDulce,
  getPrecioVigente,
  isActiveRecord,
} from '../lib/calculations';
import { generateUniqueId } from '../lib/dataIntegrity';
import type {
  AppData,
  FacturaItem,
  GastoItem,
  JustificacionDiferencia,
  MetaConfig,
  ProduccionLote,
  RepartoSemanal,
  VentaVale,
} from '../types';
import {
  buildDiffDetails,
  type EnqueueSyncOpFn,
  type LogAuditoriaFn,
  type ShowToastFn,
  type UserRole,
} from './appContextTypes';

interface UseOperationsActionsParams {
  dataRef: MutableRefObject<AppData>;
  setData: Dispatch<SetStateAction<AppData>>;
  userEmail?: string | null;
  currentUserRole: UserRole | null;
  enqueueSyncOp: EnqueueSyncOpFn;
  logAuditoria: LogAuditoriaFn;
  showToast: ShowToastFn;
}

export function useOperationsActions({
  dataRef,
  setData,
  userEmail,
  currentUserRole,
  enqueueSyncOp,
  logAuditoria,
  showToast,
}: UseOperationsActionsParams) {
  const getActorEmail = () => userEmail?.trim().toLowerCase() || 'local';

  // ----------------------------------------------------
  // PRODUCCIÓN
  // ----------------------------------------------------
  const addProduccion = (lote: Omit<ProduccionLote, 'id' | 'costo'>) => {
    const current = dataRef.current;
    const prodObj = current.productos.find((p) => p.nombre === lote.producto);
    const precioVigente = prodObj ? getPrecioVigente(prodObj, lote.fecha) : 0;
    const costo = lote.cantidad * precioVigente;
    const newLoteId = generateUniqueId('lote');
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();

    const newLote: ProduccionLote = {
      ...lote,
      id: newLoteId,
      costo,
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Producción',
      formaPago: 'No aplica',
      referenciaDocumental: `Lote ${lote.fecha}`,
      estadoRegistro: 'Activo',
      origenTipo: 'Manual',
      origenId: newLoteId,
    };

    const pagoUnit = getPagoPorDulce(lote.producto, current.meta);
    const importeSalario = lote.cantidad * pagoUnit;

    const newSalaryGasto: GastoItem = {
      id: `gst-prod-${newLoteId}`,
      fecha: lote.fecha,
      categoria: 'Salarios',
      concepto: `Salario ${lote.producto}`,
      importe: importeSalario,
      formaPago: 'Efectivo',
      tipoSalario: 'Trabajadores',
      loteId: newLoteId,
      generadoPor: 'Producción',
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Salario Producción',
      referenciaDocumental: `Lote ${lote.fecha} (${lote.producto})`,
      estadoRegistro: 'Activo',
      origenTipo: 'Producción',
      origenId: newLoteId,
    };

    setData((prev) => ({
      ...prev,
      produccion: [newLote, ...prev.produccion],
      gastos: [newSalaryGasto, ...prev.gastos],
    }));

    enqueueSyncOp({
      label: `Nuevo lote ${newLote.producto} (${newLote.fecha})`,
      targetPaths: [`produccion/${newLote.id}`, `gastos/${newSalaryGasto.id}`],
      payload: { kind: 'produccion_save', lote: newLote, gasto: newSalaryGasto, isUpdate: false },
    });

    logAuditoria(
      'Creación',
      'Producción',
      `Nuevo lote: ${newLote.producto} (${newLote.fecha}) - Cantidad: ${newLote.cantidad}`,
      `ID: ${newLote.id}, Salario generado: ${importeSalario}`
    );
  };

  const updateProduccion = (id: string, lote: Partial<ProduccionLote>) => {
    const current = dataRef.current;
    const target = current.produccion.find((p) => p.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;

    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const merged: ProduccionLote = {
      ...target,
      ...lote,
      tipoOperacion: target.tipoOperacion || 'Producción',
      formaPago: target.formaPago || 'No aplica',
      estadoRegistro: target.estadoRegistro || 'Activo',
      origenTipo: target.origenTipo || 'Manual',
      origenId: target.origenId || target.id,
      referenciaDocumental: target.referenciaDocumental || `Lote ${lote.fecha || target.fecha}`,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };
    const prodObj = current.productos.find((prod) => prod.nombre === merged.producto);
    const precioVigente = prodObj ? getPrecioVigente(prodObj, merged.fecha) : 0;
    merged.costo = merged.cantidad * precioVigente;

    const linkedGasto = current.gastos.find((g) => g.loteId === id);
    const pagoUnit = getPagoPorDulce(merged.producto, current.meta);
    const updatedGasto: GastoItem | null = linkedGasto
      ? {
          ...linkedGasto,
          fecha: merged.fecha,
          concepto: `Salario ${merged.producto}`,
          importe: merged.cantidad * pagoUnit,
          tipoOperacion: linkedGasto.tipoOperacion || 'Salario Producción',
          estadoRegistro: linkedGasto.estadoRegistro || 'Activo',
          origenTipo: 'Producción',
          origenId: merged.id,
          referenciaDocumental: `Lote ${merged.fecha} (${merged.producto})`,
          modificadoPor: actor,
          fechaModificacion: nowIso,
        }
      : null;

    setData((prev) => ({
      ...prev,
      produccion: prev.produccion.map((p) => (p.id === id ? merged : p)),
      gastos: updatedGasto
        ? prev.gastos.map((g) => (g.id === updatedGasto.id ? updatedGasto : g))
        : prev.gastos,
    }));

    const targetPaths = updatedGasto
      ? [`produccion/${merged.id}`, `gastos/${updatedGasto.id}`]
      : [`produccion/${merged.id}`];

    enqueueSyncOp({
      label: `Editar lote ${merged.producto} (${merged.fecha})`,
      targetPaths,
      checkConflictPaths: targetPaths,
      payload: { kind: 'produccion_save', lote: merged, gasto: updatedGasto, isUpdate: true },
    });

    const diffStr = buildDiffDetails([
      ['Fecha', target.fecha, merged.fecha],
      ['Producto', target.producto, merged.producto],
      ['Cantidad', target.cantidad, merged.cantidad],
      ['Merma', target.merma || 0, merged.merma || 0],
      ['Valor', target.costo, merged.costo],
    ]);

    logAuditoria(
      'Modificación',
      'Producción',
      `Lote ${merged.producto} (${merged.fecha}) modificado`,
      `ID: ${merged.id}${diffStr ? ` | ${diffStr}` : ''}`
    );
  };

  const deleteProduccion = (id: string, motivo?: string) => {
    const target = dataRef.current.produccion.find((p) => p.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;

    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const reason = (motivo || '').trim() || 'Anulación manual de lote de producción';

    const annulledLote: ProduccionLote = {
      ...target,
      tipoOperacion: target.tipoOperacion || 'Producción',
      formaPago: target.formaPago || 'No aplica',
      referenciaDocumental: target.referenciaDocumental || `Lote ${target.fecha}`,
      origenTipo: target.origenTipo || 'Manual',
      origenId: target.origenId || target.id,
      estadoRegistro: 'Anulado',
      anuladoPor: actor,
      fechaAnulacion: nowIso,
      motivoAnulacion: reason,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    const linkedGasto = dataRef.current.gastos.find((g) => g.loteId === id);
    const annulledGasto: GastoItem | null = linkedGasto
      ? {
          ...linkedGasto,
          tipoOperacion: linkedGasto.tipoOperacion || 'Salario Producción',
          referenciaDocumental:
            linkedGasto.referenciaDocumental || `Lote ${target.fecha} (${target.producto})`,
          origenTipo: 'Producción',
          origenId: target.id,
          estadoRegistro: 'Anulado',
          anuladoPor: actor,
          fechaAnulacion: nowIso,
          motivoAnulacion: `Anulación de lote: ${reason}`,
          modificadoPor: actor,
          fechaModificacion: nowIso,
        }
      : null;

    setData((prev) => ({
      ...prev,
      produccion: prev.produccion.map((p) => (p.id === id ? annulledLote : p)),
      gastos: annulledGasto
        ? prev.gastos.map((g) => (g.id === annulledGasto.id ? annulledGasto : g))
        : prev.gastos,
    }));

    const targetPaths = annulledGasto
      ? [`produccion/${id}`, `gastos/${annulledGasto.id}`]
      : [`produccion/${id}`];
    enqueueSyncOp({
      label: `Anular lote ${target.producto} (${target.fecha})`,
      targetPaths,
      checkConflictPaths: targetPaths,
      payload: { kind: 'produccion_annul', lote: annulledLote, gasto: annulledGasto },
    });

    logAuditoria(
      'Anulación',
      'Producción',
      `Lote ${target.producto} (${target.fecha}) anulado`,
      `Motivo: ${reason}`
    );
    showToast('info', `Lote ${target.producto} (${target.fecha}) anulado y conservado en historial.`);
  };

  // ----------------------------------------------------
  // VENTAS
  // ----------------------------------------------------
  const getNextValeNumber = (): string => {
    let maxInt = 0;
    dataRef.current.ventas.forEach((v) => {
      const match = v.vale.match(/^\d+/);
      if (match) {
        const val = parseInt(match[0], 10);
        if (!isNaN(val) && val > maxInt) {
          maxInt = val;
        }
      }
    });
    return String(maxInt + 1);
  };

  const addVenta = (venta: Omit<VentaVale, 'id' | 'vale'>) => {
    const nextVale = getNextValeNumber();
    const newId = generateUniqueId('vnt');
    const cleanCliente = venta.cliente === 'Mostrador / Público general' ? 'Otros' : venta.cliente;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();

    const newVenta: VentaVale = {
      ...venta,
      id: newId,
      vale: nextVale,
      cliente: cleanCliente,
      formaPago: venta.formaPago || 'Efectivo',
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Venta',
      referenciaDocumental: `Vale #${nextVale}`,
      estadoRegistro: 'Activo',
      origenTipo: 'Manual',
      origenId: newId,
    };

    const numericNext = parseInt(nextVale, 10);
    const nextSiguiente = !isNaN(numericNext) ? numericNext + 1 : dataRef.current.meta.siguienteVale;

    setData((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        siguienteVale: nextSiguiente,
      },
      ventas: [newVenta, ...prev.ventas],
    }));

    enqueueSyncOp({
      label: `Nueva venta Vale #${newVenta.vale} - ${newVenta.cliente}`,
      targetPaths: [`ventas/${newVenta.id}`, 'config/meta'],
      payload: { kind: 'venta_create', venta: newVenta, nextSiguienteVale: nextSiguiente },
    });

    logAuditoria(
      'Creación',
      'Ventas',
      `Venta Vale #${newVenta.vale} registrada - Cliente: ${newVenta.cliente}`,
      `Total: ${newVenta.importeTotal}, Líneas: ${newVenta.lineas.length}`
    );
  };

  const updateVenta = (id: string, patch: Partial<VentaVale>) => {
    const target = dataRef.current.ventas.find((v) => v.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const updated: VentaVale = {
      ...target,
      ...patch,
      tipoOperacion: target.tipoOperacion || 'Venta',
      referenciaDocumental: target.referenciaDocumental || `Vale #${target.vale}`,
      estadoRegistro: target.estadoRegistro || 'Activo',
      origenTipo: target.origenTipo || 'Manual',
      origenId: target.origenId || target.id,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };
    if (updated.cliente === 'Mostrador / Público general') {
      updated.cliente = 'Otros';
    }

    setData((prev) => ({
      ...prev,
      ventas: prev.ventas.map((v) => (v.id === id ? updated : v)),
    }));
    enqueueSyncOp({
      label: `Editar venta Vale #${updated.vale}`,
      targetPaths: [`ventas/${updated.id}`],
      checkConflictPaths: [`ventas/${updated.id}`],
      payload: { kind: 'entity_set', col: 'ventas', entity: updated, isUpdate: true },
    });

    const diffStr = buildDiffDetails([
      ['Fecha', target.fecha, updated.fecha],
      ['Cliente', target.cliente, updated.cliente],
      ['FormaPago', target.formaPago || 'Efectivo', updated.formaPago || 'Efectivo'],
      ['Total', target.importeTotal, updated.importeTotal],
      ['Nota', target.nota || '', updated.nota || ''],
    ]);

    logAuditoria(
      'Modificación',
      'Ventas',
      `Venta Vale #${updated.vale} modificada - Cliente: ${updated.cliente}`,
      diffStr || `Importe total: ${updated.importeTotal}`
    );
  };

  const deleteVenta = (id: string, motivo?: string) => {
    const target = dataRef.current.ventas.find((v) => v.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const annulledVenta: VentaVale = {
      ...target,
      tipoOperacion: target.tipoOperacion || 'Venta',
      referenciaDocumental: target.referenciaDocumental || `Vale #${target.vale}`,
      origenTipo: target.origenTipo || 'Manual',
      origenId: target.origenId || target.id,
      estadoRegistro: 'Anulado',
      anuladoPor: actor,
      fechaAnulacion: nowIso,
      motivoAnulacion: (motivo || '').trim() || 'Anulación manual de venta',
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    setData((prev) => ({
      ...prev,
      ventas: prev.ventas.map((v) => (v.id === id ? annulledVenta : v)),
    }));
    enqueueSyncOp({
      label: `Anular venta Vale #${target.vale}`,
      targetPaths: [`ventas/${id}`],
      checkConflictPaths: [`ventas/${id}`],
      payload: { kind: 'entity_set', col: 'ventas', entity: annulledVenta, isUpdate: true },
    });

    logAuditoria(
      'Anulación',
      'Ventas',
      `Venta Vale #${target.vale} anulada`,
      `Motivo: ${annulledVenta.motivoAnulacion}`
    );
    showToast('info', `Vale #${target.vale} anulado y conservado en historial.`);
  };

  // ----------------------------------------------------
  // GASTOS
  // ----------------------------------------------------
  const addGasto = (gasto: Omit<GastoItem, 'id'>) => {
    const newId = generateUniqueId('gst');
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const newGasto: GastoItem = {
      ...gasto,
      id: newId,
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion:
        gasto.generadoPor === 'Producción'
          ? 'Salario Producción'
          : gasto.generadoPor === 'Reparto'
          ? 'Pago Reparto'
          : 'Gasto',
      referenciaDocumental: gasto.referenciaDocumental?.trim() || `Gasto ${gasto.fecha}`,
      estadoRegistro: 'Activo',
      origenTipo: gasto.generadoPor || 'Manual',
      origenId: gasto.loteId || gasto.repartoId || newId,
    };
    setData((prev) => ({
      ...prev,
      gastos: [newGasto, ...prev.gastos],
    }));
    enqueueSyncOp({
      label: `Nuevo gasto: ${newGasto.concepto || newGasto.categoria} (${newGasto.fecha})`,
      targetPaths: [`gastos/${newGasto.id}`],
      payload: { kind: 'entity_set', col: 'gastos', entity: newGasto, isUpdate: false },
    });

    logAuditoria(
      'Creación',
      'Gastos',
      `Gasto registrado: ${newGasto.concepto} (${newGasto.categoria})`,
      `Importe: ${newGasto.importe}, Pago: ${newGasto.formaPago}`
    );
  };

  const updateGasto = (id: string, patch: Partial<GastoItem>) => {
    const target = dataRef.current.gastos.find((g) => g.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const baseUpdated: GastoItem = target.generadoPor
      ? { ...target, fecha: patch.fecha || target.fecha, importe: patch.importe ?? target.importe }
      : { ...target, ...patch };
    const updated: GastoItem = {
      ...baseUpdated,
      tipoOperacion:
        baseUpdated.tipoOperacion ||
        (baseUpdated.generadoPor === 'Producción'
          ? 'Salario Producción'
          : baseUpdated.generadoPor === 'Reparto'
          ? 'Pago Reparto'
          : 'Gasto'),
      referenciaDocumental:
        patch.referenciaDocumental !== undefined
          ? patch.referenciaDocumental.trim() || `Gasto ${baseUpdated.fecha}`
          : baseUpdated.referenciaDocumental || `Gasto ${baseUpdated.fecha}`,
      estadoRegistro: baseUpdated.estadoRegistro || 'Activo',
      origenTipo: baseUpdated.origenTipo || baseUpdated.generadoPor || 'Manual',
      origenId: baseUpdated.origenId || baseUpdated.loteId || baseUpdated.repartoId || baseUpdated.id,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    setData((prev) => ({
      ...prev,
      gastos: prev.gastos.map((g) => (g.id === id ? updated : g)),
    }));
    enqueueSyncOp({
      label: `Editar gasto: ${updated.concepto}`,
      targetPaths: [`gastos/${updated.id}`],
      checkConflictPaths: [`gastos/${updated.id}`],
      payload: { kind: 'entity_set', col: 'gastos', entity: updated, isUpdate: true },
    });

    const diffStr = buildDiffDetails([
      ['Fecha', target.fecha, updated.fecha],
      ['Categoría', target.categoria, updated.categoria],
      ['Concepto', target.concepto, updated.concepto],
      ['Importe', target.importe, updated.importe],
      ['FormaPago', target.formaPago, updated.formaPago],
      ['Ref', target.referenciaDocumental || '', updated.referenciaDocumental || ''],
    ]);

    logAuditoria(
      'Modificación',
      'Gastos',
      `Gasto modificado: ${updated.concepto}`,
      diffStr || `Importe: ${updated.importe}`
    );
  };

  const deleteGasto = (id: string, motivo?: string) => {
    const target = dataRef.current.gastos.find((g) => g.id === id);
    if (!target || target.estadoRegistro === 'Anulado' || target.generadoPor) return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const annulledGasto: GastoItem = {
      ...target,
      tipoOperacion: target.tipoOperacion || 'Gasto',
      referenciaDocumental: target.referenciaDocumental || `Gasto ${target.fecha}`,
      origenTipo: target.origenTipo || 'Manual',
      origenId: target.origenId || target.id,
      estadoRegistro: 'Anulado',
      anuladoPor: actor,
      fechaAnulacion: nowIso,
      motivoAnulacion: (motivo || '').trim() || 'Anulación manual de gasto',
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    setData((prev) => ({
      ...prev,
      gastos: prev.gastos.map((g) => (g.id === id ? annulledGasto : g)),
    }));
    enqueueSyncOp({
      label: `Anular gasto: ${target.concepto}`,
      targetPaths: [`gastos/${id}`],
      checkConflictPaths: [`gastos/${id}`],
      payload: { kind: 'entity_set', col: 'gastos', entity: annulledGasto, isUpdate: true },
    });

    logAuditoria(
      'Anulación',
      'Gastos',
      `Gasto anulado: ${target.concepto}`,
      `Motivo: ${annulledGasto.motivoAnulacion}`
    );
    showToast('info', `Gasto "${target.concepto}" anulado y conservado en historial.`);
  };

  // ----------------------------------------------------
  // CAJA & REPARTOS
  // ----------------------------------------------------
  const marcarRepartoPagado = (repartoId: string, fechaPago: string) => {
    const reparto = dataRef.current.repartos.find((r) => r.id === repartoId);
    if (!reparto) return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const refDoc = `Reparto ${reparto.desde} al ${reparto.hasta}`;

    const adminExpense: GastoItem = {
      id: generateUniqueId(`gst-rep-${repartoId}-adm`),
      fecha: fechaPago,
      categoria: 'Salarios',
      concepto: 'Salario Administrador',
      importe: reparto.administrador,
      formaPago: 'Efectivo',
      tipoSalario: 'Administrador',
      repartoId,
      generadoPor: 'Reparto',
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Pago Reparto',
      referenciaDocumental: refDoc,
      estadoRegistro: 'Activo',
      origenTipo: 'Reparto',
      origenId: repartoId,
    };

    const tataoExpense: GastoItem = {
      id: generateUniqueId(`gst-rep-${repartoId}-tat`),
      fecha: fechaPago,
      categoria: 'Salarios',
      concepto: 'Salario Tatao',
      importe: reparto.tatao,
      formaPago: 'Efectivo',
      tipoSalario: 'Dueños',
      repartoId,
      generadoPor: 'Reparto',
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Pago Reparto',
      referenciaDocumental: refDoc,
      estadoRegistro: 'Activo',
      origenTipo: 'Reparto',
      origenId: repartoId,
    };

    const carlosExpense: GastoItem = {
      id: generateUniqueId(`gst-rep-${repartoId}-car`),
      fecha: fechaPago,
      categoria: 'Salarios',
      concepto: 'Salario Carlos',
      importe: reparto.carlos,
      formaPago: 'Efectivo',
      tipoSalario: 'Dueños',
      repartoId,
      generadoPor: 'Reparto',
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Pago Reparto',
      referenciaDocumental: refDoc,
      estadoRegistro: 'Activo',
      origenTipo: 'Reparto',
      origenId: repartoId,
    };

    const updatedReparto: RepartoSemanal = {
      ...reparto,
      estado: 'Pagado',
      fechaPago,
      formaPago: 'Efectivo',
      fechaRegistro: reparto.fechaRegistro || nowIso,
      usuarioResponsable: reparto.usuarioResponsable || actor,
      tipoOperacion: 'Pago Reparto',
      referenciaDocumental: refDoc,
      estadoRegistro: 'Activo',
      origenTipo: 'Reparto',
      origenId: repartoId,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    setData((prev) => ({
      ...prev,
      repartos: prev.repartos.map((r) => (r.id === repartoId ? updatedReparto : r)),
      gastos: [adminExpense, tataoExpense, carlosExpense, ...prev.gastos],
    }));

    enqueueSyncOp({
      label: `Pagar reparto ${reparto.desde} al ${reparto.hasta}`,
      targetPaths: [
        `repartos/${repartoId}`,
        `gastos/${adminExpense.id}`,
        `gastos/${tataoExpense.id}`,
        `gastos/${carlosExpense.id}`,
      ],
      checkConflictPaths: [`repartos/${repartoId}`],
      payload: {
        kind: 'reparto_pagar',
        reparto: updatedReparto,
        gastos: [adminExpense, tataoExpense, carlosExpense],
      },
    });

    logAuditoria(
      'Modificación',
      'Caja y Repartos',
      `Reparto semanal pagado: ${reparto.desde} al ${reparto.hasta}`,
      `Admin: ${reparto.administrador}, Tatao: ${reparto.tatao}, Carlos: ${reparto.carlos}`
    );
  };

  const deshacerRepartoPagado = (repartoId: string) => {
    const reparto = dataRef.current.repartos.find((r) => r.id === repartoId);
    if (!reparto) return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const refDoc = `Reparto ${reparto.desde} al ${reparto.hasta}`;

    const updatedReparto: RepartoSemanal = {
      ...reparto,
      estado: 'Pendiente',
      fechaPago: null,
      formaPago: 'No aplica',
      tipoOperacion: reparto.tipoOperacion || 'Pago Reparto',
      referenciaDocumental: reparto.referenciaDocumental || refDoc,
      estadoRegistro: 'Activo',
      origenTipo: 'Reparto',
      origenId: repartoId,
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    const annulledGastos: GastoItem[] = dataRef.current.gastos
      .filter((g) => g.repartoId === repartoId && isActiveRecord(g))
      .map((g) => ({
        ...g,
        tipoOperacion: g.tipoOperacion || 'Pago Reparto',
        referenciaDocumental: g.referenciaDocumental || refDoc,
        origenTipo: 'Reparto',
        origenId: repartoId,
        estadoRegistro: 'Anulado',
        anuladoPor: actor,
        fechaAnulacion: nowIso,
        motivoAnulacion: 'Reversión de pago de reparto semanal',
        modificadoPor: actor,
        fechaModificacion: nowIso,
      }));
    const annulledMap = new Map(annulledGastos.map((g) => [g.id, g]));

    setData((prev) => ({
      ...prev,
      repartos: prev.repartos.map((r) => (r.id === repartoId ? updatedReparto : r)),
      gastos: prev.gastos.map((g) => annulledMap.get(g.id) || g),
    }));

    enqueueSyncOp({
      label: `Deshacer pago reparto ${reparto.desde} al ${reparto.hasta}`,
      targetPaths: [`repartos/${repartoId}`, ...annulledGastos.map((g) => `gastos/${g.id}`)],
      checkConflictPaths: [`repartos/${repartoId}`],
      payload: { kind: 'reparto_deshacer', reparto: updatedReparto, annulledGastos },
    });

    logAuditoria(
      'Anulación',
      'Caja y Repartos',
      `Pago de reparto revertido: ${reparto.desde} al ${reparto.hasta}`,
      'Salarios de reparto anulados en historial'
    );
    showToast('info', 'Pago de reparto revertido; los salarios generados quedaron anulados en el historial.');
  };

  const updateReglasReparto = (fondoPct: number, administradorPct: number, duenos: string[]) => {
    const current = dataRef.current;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();
    const newMeta: MetaConfig = {
      ...current.meta,
      reparto: { fondoPct, administradorPct, duenos },
    };

    const updatedPending: RepartoSemanal[] = [];
    const updatedRepartos = current.repartos.map((r) => {
      if (r.estado === 'Pendiente') {
        const calc = calculateReparto(r.ganancia, fondoPct, administradorPct, duenos.length);
        const upd: RepartoSemanal = {
          ...r,
          administrador: calc.administrador,
          tatao: calc.cadaDueno,
          carlos: calc.cadaDueno,
          modificadoPor: actor,
          fechaModificacion: nowIso,
        };
        updatedPending.push(upd);
        return upd;
      }
      return r;
    });

    setData((prev) => ({
      ...prev,
      meta: newMeta,
      repartos: updatedRepartos,
    }));

    enqueueSyncOp({
      label: 'Actualizar reglas de reparto',
      targetPaths: ['config/meta', ...updatedPending.map((r) => `repartos/${r.id}`)],
      checkConflictPaths: ['config/meta'],
      payload: { kind: 'reparto_reglas', meta: newMeta, updatedRepartos: updatedPending },
    });

    const diffStr = buildDiffDetails([
      ['Fondo %', `${Math.round((current.meta.reparto?.fondoPct ?? 0.3) * 100)}%`, `${Math.round(fondoPct * 100)}%`],
      ['Admin %', `${Math.round((current.meta.reparto?.administradorPct ?? 0.2) * 100)}%`, `${Math.round(administradorPct * 100)}%`],
      ['Dueños', (current.meta.reparto?.duenos || []).join(', '), duenos.join(', ')],
    ]);
    logAuditoria(
      'Modificación',
      'Caja y Repartos',
      'Reglas de reparto semanal actualizadas',
      diffStr || `Pendientes recalculados: ${updatedPending.length}`
    );
  };

  const updateCajaConfig = (saldoInicial: number, fechaInicio: string) => {
    if (userEmail && currentUserRole !== 'Administrador') {
      showToast('error', 'Solo un Administrador puede modificar el saldo inicial de Caja.');
      return;
    }
    const cleanSaldo = Number.isFinite(saldoInicial) && saldoInicial >= 0 ? saldoInicial : 0;
    const cleanFecha = (fechaInicio || '').trim() || dataRef.current.caja.fechaInicio || '2026-09-21';
    const prevCaja = dataRef.current.caja;
    const newCaja = {
      saldoInicial: cleanSaldo,
      fechaInicio: cleanFecha,
    };

    setData((prev) => ({
      ...prev,
      caja: newCaja,
    }));

    enqueueSyncOp({
      label: 'Actualizar saldo inicial de Caja',
      targetPaths: ['config/caja'],
      checkConflictPaths: ['config/caja'],
      payload: { kind: 'config_caja_save', caja: newCaja },
    });

    const diffStr = buildDiffDetails([
      ['Saldo Inicial', prevCaja.saldoInicial, cleanSaldo],
      ['Fecha Inicio', prevCaja.fechaInicio, cleanFecha],
    ]);
    logAuditoria(
      'Modificación',
      'Caja y Repartos',
      'Saldo inicial de Caja actualizado',
      diffStr || `Saldo: ${cleanSaldo} | Inicio: ${cleanFecha}`
    );
    showToast('success', 'Saldo inicial de Caja actualizado correctamente.');
  };

  // ----------------------------------------------------
  // FACTURAS
  // ----------------------------------------------------
  const getNextFacturaNumber = (): string => {
    const list = dataRef.current.facturas || [];
    let max = 0;
    list.forEach((f) => {
      const match = f.numero.match(/FAC-(\d+)/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (!isNaN(n) && n > max) max = n;
      }
    });
    return `FAC-${String(max + 1).padStart(3, '0')}`;
  };

  const addFactura = (factura: Omit<FacturaItem, 'id'>): { ok: boolean; message?: string } => {
    const requestedVales = factura.valesIncluidos || [];
    const activeFacturas = (dataRef.current.facturas || []).filter(isActiveRecord);
    const duplicateHits: string[] = [];
    requestedVales.forEach((vId) => {
      const existingFac = activeFacturas.find((f) => (f.valesIncluidos || []).includes(vId));
      if (existingFac) {
        const vObj = dataRef.current.ventas.find((v) => v.id === vId);
        duplicateHits.push(`Vale #${vObj?.vale || vId} (ya en ${existingFac.numero})`);
      }
    });

    if (duplicateHits.length > 0) {
      const msg = `No se puede emitir la factura: ${duplicateHits.join(', ')} ya fue facturado.`;
      showToast('error', msg, 5000);
      return { ok: false, message: msg };
    }

    const newId = generateUniqueId('fac');
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();

    const includedSales = dataRef.current.ventas.filter((v) => requestedVales.includes(v.id));
    const paymentMethods = new Set(includedSales.map((v) => v.formaPago || 'Efectivo'));
    const resolvedFormaPago: FacturaItem['formaPago'] =
      factura.formaPago ||
      (paymentMethods.size === 0
        ? 'No aplica'
        : paymentMethods.size === 1
        ? (Array.from(paymentMethods)[0] as 'Efectivo' | 'Transferencia')
        : 'Mixto');

    const newFactura: FacturaItem = {
      ...factura,
      id: newId,
      formaPago: resolvedFormaPago,
      fechaRegistro: nowIso,
      usuarioResponsable: actor,
      tipoOperacion: 'Facturación',
      referenciaDocumental: factura.numero,
      estadoRegistro: 'Activo',
      origenTipo: requestedVales.length > 0 ? 'Venta' : 'Manual',
      origenId: requestedVales[0] || newId,
    };
    setData((prev) => ({
      ...prev,
      facturas: [newFactura, ...(prev.facturas || [])],
    }));
    enqueueSyncOp({
      label: `Nueva factura ${newFactura.numero} - ${newFactura.cliente}`,
      targetPaths: [`facturas/${newFactura.id}`],
      payload: { kind: 'entity_set', col: 'facturas', entity: newFactura, isUpdate: false },
    });

    logAuditoria(
      'Creación',
      'Facturación',
      `Factura emitida #${newFactura.numero} - Cliente: ${newFactura.cliente}`,
      `Importe: ${newFactura.importeTotal}, Pago: ${resolvedFormaPago}, Vales incluidos: ${requestedVales.length}`
    );
    return { ok: true };
  };

  const deleteFactura = (id: string, motivo?: string) => {
    const target = (dataRef.current.facturas || []).find((f) => f.id === id);
    if (!target || target.estadoRegistro === 'Anulado') return;
    const nowIso = new Date().toISOString();
    const actor = getActorEmail();

    const annulledFactura: FacturaItem = {
      ...target,
      tipoOperacion: target.tipoOperacion || 'Facturación',
      referenciaDocumental: target.referenciaDocumental || target.numero,
      origenTipo: target.origenTipo || (target.valesIncluidos?.length ? 'Venta' : 'Manual'),
      origenId: target.origenId || target.valesIncluidos?.[0] || target.id,
      estadoRegistro: 'Anulado',
      anuladoPor: actor,
      fechaAnulacion: nowIso,
      motivoAnulacion: (motivo || '').trim() || 'Anulación manual de factura',
      modificadoPor: actor,
      fechaModificacion: nowIso,
    };

    setData((prev) => ({
      ...prev,
      facturas: (prev.facturas || []).map((f) => (f.id === id ? annulledFactura : f)),
    }));
    enqueueSyncOp({
      label: `Anular factura ${target.numero}`,
      targetPaths: [`facturas/${id}`],
      checkConflictPaths: [`facturas/${id}`],
      payload: { kind: 'entity_set', col: 'facturas', entity: annulledFactura, isUpdate: true },
    });

    logAuditoria(
      'Anulación',
      'Facturación',
      `Factura #${target.numero} anulada`,
      `Motivo: ${annulledFactura.motivoAnulacion}`
    );
    showToast('info', `Factura ${target.numero} anulada y conservada en historial.`);
  };

  // ----------------------------------------------------
  // JUSTIFICACIONES DE CONCILIACIÓN
  // ----------------------------------------------------
  const addJustificacion = (fecha: string, nota: string, producto?: string) => {
    const newId = generateUniqueId('just');
    const newJust: JustificacionDiferencia = {
      id: newId,
      fecha,
      producto: producto || undefined,
      nota,
      fechaRegistro: new Date().toISOString(),
    };

    const existing = dataRef.current.justificaciones || [];
    const replacedIds = existing
      .filter((j) => j.fecha === fecha && (j.producto || '') === (producto || ''))
      .map((j) => j.id);
    const updated = [
      newJust,
      ...existing.filter((j) => !(j.fecha === fecha && (j.producto || '') === (producto || ''))),
    ];

    try {
      localStorage.setItem('dulceria_tatao_justificaciones', JSON.stringify(updated));
    } catch {}

    setData((prev) => ({
      ...prev,
      justificaciones: updated,
    }));

    enqueueSyncOp({
      label: `Justificación conciliación (${fecha})`,
      targetPaths: [`justificaciones/${newJust.id}`],
      payload: { kind: 'justificacion_replace', newJust, replacedIds },
    });

    logAuditoria(
      'Creación',
      'Alertas y Conciliación',
      `Justificación registrada (${fecha}${producto ? ` - ${producto}` : ''})`,
      nota
    );
  };

  const updateJustificacion = (id: string, nota: string) => {
    const target = (dataRef.current.justificaciones || []).find((j) => j.id === id);
    if (!target) return;
    const updatedJust = { ...target, nota, fechaRegistro: new Date().toISOString() };
    const updated = (dataRef.current.justificaciones || []).map((j) => (j.id === id ? updatedJust : j));

    try {
      localStorage.setItem('dulceria_tatao_justificaciones', JSON.stringify(updated));
    } catch {}

    setData((prev) => ({ ...prev, justificaciones: updated }));
    enqueueSyncOp({
      label: `Editar justificación (${updatedJust.fecha})`,
      targetPaths: [`justificaciones/${updatedJust.id}`],
      checkConflictPaths: [`justificaciones/${updatedJust.id}`],
      payload: { kind: 'entity_set', col: 'justificaciones', entity: updatedJust, isUpdate: true },
    });

    logAuditoria(
      'Modificación',
      'Alertas y Conciliación',
      `Justificación editada (${updatedJust.fecha})`,
      buildDiffDetails([['Nota', target.nota, nota]])
    );
  };

  const deleteJustificacion = (id: string) => {
    const target = (dataRef.current.justificaciones || []).find((j) => j.id === id);
    const updated = (dataRef.current.justificaciones || []).filter((j) => j.id !== id);
    try {
      localStorage.setItem('dulceria_tatao_justificaciones', JSON.stringify(updated));
    } catch {}
    setData((prev) => ({ ...prev, justificaciones: updated }));
    enqueueSyncOp({
      label: `Eliminar justificación (${id})`,
      targetPaths: [`justificaciones/${id}`],
      checkConflictPaths: [`justificaciones/${id}`],
      payload: { kind: 'entity_delete', col: 'justificaciones', entityId: id },
    });

    if (target) {
      logAuditoria(
        'Eliminación',
        'Alertas y Conciliación',
        `Justificación eliminada (${target.fecha})`,
        target.nota
      );
    }
  };

  return {
    addProduccion,
    updateProduccion,
    deleteProduccion,
    getNextValeNumber,
    addVenta,
    updateVenta,
    deleteVenta,
    addGasto,
    updateGasto,
    deleteGasto,
    marcarRepartoPagado,
    deshacerRepartoPagado,
    updateReglasReparto,
    updateCajaConfig,
    getNextFacturaNumber,
    addFactura,
    deleteFactura,
    addJustificacion,
    updateJustificacion,
    deleteJustificacion,
  };
}
