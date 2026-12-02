import initialJson from '../data/datos_tatao.json';
import { repairDatasetIntegrity } from '../lib/dataIntegrity';
import type {
  AlmacenItem,
  AppData,
  FacturaItem,
  Producto,
  UsuarioAutorizado,
} from '../types';

export const STORAGE_KEY = 'dulceria_tatao_data_v2';
export const NOTES_KEY = 'dulceria_tatao_reconciliation_note';

export function normalizeData(raw: Partial<AppData> | null | undefined): AppData {
  const init = initialJson as unknown as AppData;
  if (!raw || typeof raw !== 'object') {
    return normalizeData(init);
  }

  const rawClients = Array.isArray(raw.clientes) ? raw.clientes : init.clientes || [];
  const rawVentas = Array.isArray(raw.ventas) ? raw.ventas : init.ventas || [];

  const normalizeClientName = (name: string) => {
    if (name === 'Mostrador / Público general') return 'Otros';
    if (name === 'Nuevo') return 'Deisy';
    return name;
  };

  const normClients = [...rawClients]
    .map((c) => ({
      ...c,
      nombre: normalizeClientName(c.nombre),
    }))
    .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' }));

  const normVentas = [...rawVentas]
    .map((v) => ({
      ...v,
      cliente: normalizeClientName(v.cliente),
      formaPago: v.formaPago || 'Efectivo',
    }))
    .sort((a, b) => {
      const fCmp = (b.fecha || '').localeCompare(a.fecha || '');
      if (fCmp !== 0) return fCmp;
      return (parseInt(b.vale, 10) || 0) - (parseInt(a.vale, 10) || 0);
    });

  const normFacturas: FacturaItem[] = (Array.isArray(raw.facturas) ? raw.facturas : [])
    .filter((f) => !f.id?.startsWith('fac-vale-'))
    .map((f) => ({
      ...f,
      cliente: normalizeClientName(f.cliente),
    }))
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.numero || '').localeCompare(a.numero || ''));

  const normProduccion = [...(Array.isArray(raw.produccion) ? raw.produccion : init.produccion || [])].sort(
    (a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.id || '').localeCompare(a.id || '')
  );

  const normGastos = [...(Array.isArray(raw.gastos) ? raw.gastos : init.gastos || [])].sort(
    (a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.id || '').localeCompare(a.id || '')
  );

  const normRepartos = [...(Array.isArray(raw.repartos) ? raw.repartos : init.repartos || [])].sort((a, b) =>
    (a.desde || '').localeCompare(b.desde || '')
  );

  const normRecetas = [...(Array.isArray(raw.recetas) ? raw.recetas : [])].sort((a, b) =>
    (b.fechaCreacion || '').localeCompare(a.fechaCreacion || '') ||
    (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' })
  );

  // Migrate Almacen to include price
  const normAlmacen: AlmacenItem[] = [...(Array.isArray(raw.almacen) ? raw.almacen : init.almacen || [])]
    .map((a) => ({
      ...a,
      precio: a.precio || 0,
    }))
    .sort((a, b) => (a.codigo || '').localeCompare(b.codigo || ''));

  const defaultUsuarios: UsuarioAutorizado[] = [
    {
      id: 'usr-admin-yanosky',
      email: 'acostacastilleroyanosky@gmail.com',
      nombre: 'Yanosky Acosta (Admin)',
      rol: 'Administrador',
      fechaAgregado: '2026-11-10',
      activo: true,
    },
  ];

  const normUsuarios: UsuarioAutorizado[] =
    Array.isArray(raw.usuariosAutorizados) && raw.usuariosAutorizados.length > 0
      ? raw.usuariosAutorizados
      : defaultUsuarios;

  const rawProductos = Array.isArray(raw.productos) ? raw.productos : init.productos || [];
  const normProductos: Producto[] = [...rawProductos]
    .map((p) => ({
      ...p,
      activo: p.activo !== false,
    }))
    .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es', { sensitivity: 'base' }));

  const normJustificaciones = [...(Array.isArray(raw.justificaciones) ? raw.justificaciones : [])].sort((a, b) =>
    (b.fechaRegistro || '').localeCompare(a.fechaRegistro || '')
  );

  const normHistorialAuditoria = [...(Array.isArray(raw.historialAuditoria) ? raw.historialAuditoria : [])].sort((a, b) =>
    (b.fecha || '').localeCompare(a.fecha || '')
  );

  const normalizedBase: AppData = {
    meta: raw.meta || init.meta,
    repartos: normRepartos,
    clientes: normClients,
    productos: normProductos,
    produccion: normProduccion,
    ventas: normVentas,
    gastos: normGastos,
    almacen: normAlmacen,
    facturas: normFacturas,
    caja: raw.caja || init.caja,
    justificaciones: normJustificaciones,
    recetas: normRecetas,
    usuariosAutorizados: normUsuarios,
    historialAuditoria: normHistorialAuditoria,
  };

  return repairDatasetIntegrity(normalizedBase).data;
}

export function loadInitialAppData(): AppData {
  let result: AppData;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      result = normalizeData(parsed);
    } else {
      result = normalizeData(initialJson as unknown as AppData);
    }
  } catch (e) {
    console.error('Error loading data from localStorage', e);
    result = normalizeData(initialJson as unknown as AppData);
  }

  try {
    const savedJust = localStorage.getItem('dulceria_tatao_justificaciones');
    if (savedJust) {
      const parsedJust = JSON.parse(savedJust);
      if (
        Array.isArray(parsedJust) &&
        parsedJust.length > 0 &&
        (!result.justificaciones || result.justificaciones.length === 0)
      ) {
        result.justificaciones = parsedJust;
      }
    }
  } catch {
    // ignore storage access issues
  }

  return result;
}

// Deterministic official seed source when Firestore is initially empty:
// Always uses the verified official baseline (src/data/datos_tatao.json).
export async function gatherOfficialInitialDataset(): Promise<AppData> {
  return normalizeData(initialJson as unknown as AppData);
}
