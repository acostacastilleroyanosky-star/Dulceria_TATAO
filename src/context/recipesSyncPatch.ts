import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import initialJson from '../data/datos_tatao.json';
import { calculatePortionCost } from '../lib/calculations';
import type { PendingSyncOperation } from '../lib/syncQueue';
import type { AlmacenItem, AppData, Receta } from '../types';
import type { EnqueueSyncOpFn, LogAuditoriaFn, ShowToastFn } from './appContextTypes';

export interface RecipesPatchDeps {
  dataRef: MutableRefObject<AppData>;
  setData: Dispatch<SetStateAction<AppData>>;
  pendingQueueRef: MutableRefObject<PendingSyncOperation[]>;
  enqueueSyncOp: EnqueueSyncOpFn;
  logAuditoria: LogAuditoriaFn;
  showToast: ShowToastFn;
  updateReceta: (id: string, patch: Partial<Receta>) => void;
  syncKey?: string;
}

export function applyRecipesSyncPatchV5({
  dataRef,
  setData,
  pendingQueueRef,
  enqueueSyncOp,
  logAuditoria,
  showToast,
  updateReceta,
  syncKey = 'tatao_sync_recetas_patch_v5',
}: RecipesPatchDeps): void {
  try {
    if (localStorage.getItem(syncKey)) return;
  } catch {
    // ignore
  }

  const currentRecetas = [...(dataRef.current.recetas || [])];
  const currentAlmacen = [...(dataRef.current.almacen || [])];

  const normalizeName = (s: string) =>
    (s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();

  // 1. Asegurar que Huevo exista en Almacén (130 por unidad) sin duplicarlo
  let workingAlmacen = [...currentAlmacen];
  let huevoMat = workingAlmacen.find(
    (m) => m.id === 'alm-huevo' || normalizeName(m.producto).includes('huevo')
  );
  const presetAlmacen = (initialJson as unknown as AppData).almacen || [];
  if (!huevoMat) {
    const presetHuevo = presetAlmacen.find((m) => m.id === 'alm-huevo');
    if (presetHuevo) {
      huevoMat = presetHuevo;
      workingAlmacen = [presetHuevo, ...workingAlmacen];
      setData((prev) => {
        const exists = (prev.almacen || []).some(
          (m) => m.id === presetHuevo.id || normalizeName(m.producto).includes('huevo')
        );
        if (exists) return prev;
        return {
          ...prev,
          almacen: [presetHuevo, ...(prev.almacen || [])],
        };
      });
      enqueueSyncOp({
        label: `Nuevo material almacén: ${presetHuevo.producto}`,
        targetPaths: [`almacen/${presetHuevo.id}`],
        payload: { kind: 'entity_set', col: 'almacen', entity: presetHuevo, isUpdate: false },
      });
    }
  }

  const findAlmacenMatch = (materialId: string, materialNombre: string): AlmacenItem | undefined => {
    const byId = workingAlmacen.find((m) => m.id === materialId);
    if (byId) return byId;

    const fullTarget = normalizeName(materialNombre);
    const exactLabelMatches = workingAlmacen.filter((m) => {
      const label = m.marca ? `${m.producto} — ${m.marca}` : m.producto;
      return normalizeName(label) === fullTarget || normalizeName(m.producto) === fullTarget;
    });
    if (exactLabelMatches.length > 0) {
      return exactLabelMatches.find((m) => (Number(m.existencia) || 0) > 0) || exactLabelMatches[0];
    }

    const baseTarget = normalizeName(materialNombre.split('—')[0]);
    if (!baseTarget) return undefined;
    const baseMatches = workingAlmacen.filter((m) => normalizeName(m.producto) === baseTarget);
    if (baseMatches.length > 0) {
      return baseMatches.find((m) => (Number(m.existencia) || 0) > 0) || baseMatches[0];
    }
    return undefined;
  };

  // 2. Insertar únicamente las recetas faltantes en orden topológico (sub-recetas base primero)
  const presetRecetas = (initialJson as unknown as AppData).recetas || [];
  const targetIds = [
    'rec-1794465946161', // Masa de hojaldre con Masoliver
    'rec-1795774990278', // Crema Pastelera
    'rec-1795776944291', // Crema de Guayaba
    'rec-cono-de-hojaldre', // Cono de hojaldre
    'rec-pasteles', // Pasteles
    'rec-masarreal', // Masarreal
    'rec-senorita', // Señorita
  ];

  const knownRecetas: Receta[] = [...currentRecetas];
  const newRecetasToAdd: Receta[] = [];

  for (const presetId of targetIds) {
    const preset = presetRecetas.find((r) => r.id === presetId);
    if (!preset) continue;

    const alreadyExists = knownRecetas.some(
      (r) => r.id === preset.id || normalizeName(r.nombre) === normalizeName(preset.nombre)
    );
    if (alreadyExists) continue;

    const resolvedIngredientes = (preset.ingredientes || []).map((ing) => {
      if (ing.tipo === 'receta') {
        const subRec = knownRecetas.find(
          (r) => r.id === ing.materialId || normalizeName(r.nombre) === normalizeName(ing.materialNombre)
        );
        if (!subRec) return { ...ing };
        const subUnitCost =
          (subRec.unidadesRinde || 0) > 0
            ? subRec.costoTotal / (subRec.unidadesRinde || 1)
            : subRec.costoUnitario || 0;
        return {
          ...ing,
          materialId: subRec.id,
          materialNombre: subRec.nombre,
          costoPorcion: subUnitCost > 0 ? ing.cantidad * subUnitCost : ing.costoPorcion,
        };
      }

      const mat = findAlmacenMatch(ing.materialId, ing.materialNombre);
      if (!mat) return { ...ing };
      const matDisplayName = mat.marca ? `${mat.producto} — ${mat.marca}` : mat.producto;
      const computedCost = calculatePortionCost(
        mat.precio,
        mat.contenidoTotal || 1,
        mat.unidad,
        ing.cantidad,
        ing.unidadMedida
      );
      return {
        ...ing,
        materialId: mat.id,
        materialNombre: matDisplayName,
        costoPorcion: computedCost > 0 ? computedCost : ing.costoPorcion,
      };
    });

    const costoIngredientes = resolvedIngredientes.reduce(
      (sum, item) => sum + (Number(item.costoPorcion) || 0),
      0
    );
    const pctAdic = Number(preset.porcentajeAdicionalCostos) || 0;
    const pctBenef = Number(preset.porcentajeBeneficioEsperado) || 0;
    const rinde = Number(preset.unidadesRinde) > 0 ? Number(preset.unidadesRinde) : 1;
    const costoTotal = costoIngredientes * (1 + pctAdic / 100);
    const costoUnitario = costoTotal / rinde;
    const precioSugeridoUnitario = costoUnitario * (1 + pctBenef / 100);

    const newRec: Receta = {
      ...preset,
      ingredientes: resolvedIngredientes,
      costoIngredientes,
      unidadesRinde: rinde,
      porcentajeAdicionalCostos: pctAdic,
      porcentajeBeneficioEsperado: pctBenef,
      costoTotal,
      costoUnitario,
      precioSugeridoUnitario,
      fechaCreacion: new Date().toISOString(),
    };

    knownRecetas.push(newRec);
    newRecetasToAdd.push(newRec);
  }

  if (newRecetasToAdd.length > 0) {
    setData((prev) => {
      const existing = prev.recetas || [];
      const uniqueToAdd = newRecetasToAdd.filter(
        (nr) => !existing.some((r) => r.id === nr.id || normalizeName(r.nombre) === normalizeName(nr.nombre))
      );
      if (uniqueToAdd.length === 0) return prev;
      return {
        ...prev,
        recetas: [...existing, ...uniqueToAdd],
      };
    });

    for (const newRec of newRecetasToAdd) {
      const targetPath = `recetas/${newRec.id}`;
      if (!pendingQueueRef.current.some((op) => op.targetPaths.includes(targetPath))) {
        enqueueSyncOp({
          label: `Nueva receta: ${newRec.nombre}`,
          targetPaths: [targetPath],
          payload: { kind: 'entity_set', col: 'recetas', entity: newRec, isUpdate: false },
        });
      }
      logAuditoria(
        'Creación',
        'Recetas',
        `Receta sincronizada: ${newRec.nombre}`,
        `Ingredientes: ${newRec.ingredientes.length} | Rinde: ${newRec.unidadesRinde || 1} u.`
      );
    }

    showToast(
      'success',
      `Recetas actualizadas: se añadieron ${newRecetasToAdd.length} receta(s) faltante(s) sin duplicar las existentes.`,
      5500
    );
  }

  // 3. Verificar recetas existentes: actualizar saborizante antiguo o enlazar sub-recetas por nombre si faltara ID
  for (const existingRec of currentRecetas) {
    let changed = false;
    const patchedIngredientes = (existingRec.ingredientes || []).map((ing) => {
      if (
        (existingRec.id === 'rec-1795774990278' || normalizeName(existingRec.nombre) === 'crema pastelera') &&
        ing.materialId === 'alm-1794610181640'
      ) {
        changed = true;
        return {
          ...ing,
          materialId: 'alm-1794609990569',
          materialNombre: 'Saborizante — Tres leches',
        };
      }

      if (ing.tipo === 'receta') {
        const idExists = knownRecetas.some((r) => r.id === ing.materialId);
        if (!idExists) {
          const matchByName = knownRecetas.find(
            (r) => normalizeName(r.nombre) === normalizeName(ing.materialNombre)
          );
          if (matchByName) {
            changed = true;
            return {
              ...ing,
              materialId: matchByName.id,
              materialNombre: matchByName.nombre,
            };
          }
        }
      }
      return ing;
    });

    if (changed) {
      updateReceta(existingRec.id, { ingredientes: patchedIngredientes });
    }
  }

  try {
    localStorage.setItem(syncKey, 'done');
  } catch {
    // ignore
  }
}
