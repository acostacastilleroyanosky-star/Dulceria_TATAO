export type ModuleName =
  | 'Panel'
  | 'Producción'
  | 'Ventas'
  | 'Facturación'
  | 'Gastos'
  | 'Caja'
  | 'Almacén'
  | 'Precios'
  | 'Clientes'
  | 'Productos'
  | 'Materiales'
  | 'Recetas'
  | 'Alertas'
  | 'Estudio'
  | 'Ajustes'
  | 'Usuarios';

export interface GananciaPorUnidadConfig {
  producto: string;
  desde: string; // YYYY-MM-DD
  valor: number;
}

export interface RepartoConfig {
  fondoPct: number; // e.g. 0.30
  administradorPct: number; // e.g. 0.20
  duenos: string[]; // ["Tatao", "Carlos"]
}

export interface ImportTraceRecord {
  id: string;
  fecha: string; // ISO timestamp
  version: string;
  origen: string;
  archivo?: string;
  hashDatos: string;
  usuario?: string;
  resumen: {
    ventas: number;
    produccion: number;
    gastos: number;
    almacen: number;
    recetas: number;
    repartos: number;
  };
  advertencias?: string[];
}

export interface PuntoRestauracionSnapshot {
  id: string;
  fecha: string; // ISO timestamp
  motivo: string;
  version: string;
  hashDatos: string;
  resumen: {
    ventas: number;
    produccion: number;
    gastos: number;
    almacen: number;
    recetas: number;
    repartos: number;
  };
  snapshotJson: string;
}

export interface CollectionRecordDiff {
  collection: string;
  label: string;
  agregados: number;
  modificados: number;
  sinCambios: number;
  omitidosOEliminados: number;
  totalActual: number;
  totalEntrante: number;
  muestrasAgregados: string[];
  muestrasModificados: string[];
  muestrasOmitidos: string[];
}

export interface RestorationAuditReport {
  timestamp: string;
  archivo?: string;
  versionEntrante: string;
  versionAnterior: string;
  respaldoPrevioId: string;
  respaldoPrevioJson?: string;
  verificacionPostRestauracion: {
    valida: boolean;
    errores: string[];
    totalRegistros: number;
    hashDatos: string;
  };
  desgloseColecciones: CollectionRecordDiff[];
  resumenTotales: {
    totalAgregados: number;
    totalModificados: number;
    totalOmitidos: number;
  };
}

export interface MetaConfig {
  siguienteVale: number;
  periodo: {
    desde: string;
    hasta: string;
  };
  pagoPorDulceTrabajador: Record<string, number>;
  gananciaPorUnidad: GananciaPorUnidadConfig[];
  reparto: RepartoConfig;
  datosVersion?: string;
  ultimaActualizacion?: string;
  fuenteOficial?: string;
  historialImportaciones?: ImportTraceRecord[];
  puntosDeRestauracion?: PuntoRestauracionSnapshot[];
}

export type EstadoRegistro = 'Activo' | 'Anulado';

export type OrigenOperacionTipo =
  | 'Producción'
  | 'Reparto'
  | 'Venta'
  | 'Facturación'
  | 'Manual';

export type TipoOperacionFinanciera =
  | 'Producción'
  | 'Venta'
  | 'Gasto'
  | 'Salario Producción'
  | 'Pago Reparto'
  | 'Facturación';

export interface FinancialAuditMetadata {
  fechaRegistro?: string; // ISO timestamp
  usuarioResponsable?: string; // Email or local user
  tipoOperacion?: TipoOperacionFinanciera;
  referenciaDocumental?: string;
  estadoRegistro?: EstadoRegistro;
  origenTipo?: OrigenOperacionTipo;
  origenId?: string;
  modificadoPor?: string;
  fechaModificacion?: string;
  anuladoPor?: string;
  fechaAnulacion?: string;
  motivoAnulacion?: string;
}

export interface RepartoSemanal extends FinancialAuditMetadata {
  id: string;
  desde: string;
  hasta: string;
  ganancia: number;
  administrador: number;
  tatao: number;
  carlos: number;
  fechaPago: string | null;
  estado: 'Pagado' | 'Pendiente';
  formaPago?: 'Efectivo' | 'Banco/Transferencia' | 'No aplica';
}

export interface Cliente {
  id: string;
  nombre: string;
  telefono: string;
  email?: string;
  ci?: string;
  direccion?: string;
}

export interface HistoricoPrecio {
  precio: number;
  desde: string;
  hasta: string | null;
}

export interface Producto {
  id: string;
  nombre: string;
  costoUnitario: number | null;
  precioVigente: number;
  historicoPrecios: HistoricoPrecio[];
  activo?: boolean;
}

export interface ProduccionLote extends FinancialAuditMetadata {
  id: string;
  fecha: string;
  producto: string;
  cantidad: number;
  merma: number;
  costo: number;
  formaPago?: 'No aplica';
}

export interface LineaVenta {
  producto: string;
  cantidad: number;
  importe: number;
  precioUnitario?: number;
}

export interface VentaVale extends FinancialAuditMetadata {
  id: string;
  vale: string;
  fecha: string;
  cliente: string;
  lineas: LineaVenta[];
  importeTotal: number;
  formaPago?: 'Efectivo' | 'Transferencia';
  nota?: string;
}

export type CategoriaGasto =
  | 'Materias Primas'
  | 'Materiales'
  | 'Limpieza'
  | 'Electricidad'
  | 'Salarios'
  | 'Otros';

export type FormaPago = 'Efectivo' | 'Banco/Transferencia';

export interface GastoItem extends FinancialAuditMetadata {
  id: string;
  fecha: string;
  categoria: CategoriaGasto;
  concepto: string;
  importe: number;
  formaPago: FormaPago;
  tipoSalario?: 'Trabajadores' | 'Administrador' | 'Dueños';
  loteId?: string;
  repartoId?: string;
  generadoPor?: 'Producción' | 'Reparto';
}

export interface MovimientoAlmacen {
  id: string;
  fecha: string;
  tipo: 'Entrada' | 'Salida';
  cantidad: number;
  saldoResultante: number;
  concepto: string;
  comprobante?: string;
  fechaRegistro?: string;
  usuarioResponsable?: string;
}

export interface AlmacenItem {
  id: string;
  codigo: string;
  producto: string;
  marca?: string;
  presentacion?: string;
  unidad: string;
  existencia: number;
  precio: number; // Added price
  contenidoTotal?: number; // Optional bulk unit size
  fechaConteo: string;
  stockMinimo?: number;
  movimientos: MovimientoAlmacen[];
}

export interface FacturaItem extends FinancialAuditMetadata {
  id: string;
  numero: string; // e.g. "FAC-001"
  cliente: string;
  telefono: string;
  ci: string;
  direccion: string;
  fecha: string;
  periodoVales: string;
  valesIncluidos: string[]; // ids of vales
  valesDetalle: {
    vale: string;
    fecha: string;
    detalle: string;
    importe: number;
  }[];
  productosConsolidados: {
    producto: string;
    cantidad: number;
    precioUnitario: number;
    importe: number;
  }[];
  importeTotal: number;
  formaPago?: 'Efectivo' | 'Transferencia' | 'Mixto' | 'No aplica';
  observaciones?: string;
}

export interface CajaConfig {
  saldoInicial: number;
  fechaInicio: string;
}

export interface JustificacionDiferencia {
  id: string;
  fecha: string; // YYYY-MM-DD o 'General'
  producto?: string;
  nota: string;
  fechaRegistro: string;
}


export interface IngredienteReceta {
  id: string;
  materialId: string;
  materialNombre: string;
  cantidad: number;
  unidadMedida: string;
  costoPorcion: number;
  tipo: 'material' | 'receta'; // New field
}

export interface UsuarioAutorizado {
  id: string;
  email: string;
  nombre?: string;
  rol: 'Administrador' | 'Operador' | 'Lector';
  fechaAgregado: string;
  activo: boolean;
}

export interface Receta {
  id: string;
  nombre: string;
  ingredientes: IngredienteReceta[];
  costoIngredientes?: number;
  unidadesRinde?: number; // Unidades que rinde la receta
  porcentajeAdicionalCostos?: number; // % Adicional sobre costos (mano de obra, agua, electricidad, etc)
  porcentajeBeneficioEsperado?: number; // % Beneficio esperado
  costoTotal: number; // Costo total incluyendo porcentaje adicional
  costoUnitario?: number; // Costo por unidad
  precioSugeridoUnitario?: number; // Precio con beneficio esperado
  fechaCreacion?: string;
  observaciones?: string;
  notas?: string; // Nombre alternativo Notas
}

export interface HistorialAuditoriaItem {
  id: string;
  fecha: string; // ISO timestamp
  usuarioEmail: string;
  nombreUsuario: string;
  rol: 'Administrador' | 'Operador' | 'Lector';
  accion: 'Acceso / Login' | 'Creación' | 'Modificación' | 'Anulación' | 'Eliminación' | 'Cambio de Rol';
  modulo: string;
  descripcion: string;
  detalles?: string;
}

export interface AppData {
  meta: MetaConfig;
  repartos: RepartoSemanal[];
  clientes: Cliente[];
  productos: Producto[];
  produccion: ProduccionLote[];
  ventas: VentaVale[];
  gastos: GastoItem[];
  almacen: AlmacenItem[];
  facturas?: FacturaItem[];
  caja: CajaConfig;
  justificaciones?: JustificacionDiferencia[];
  recetas?: Receta[];
  usuariosAutorizados?: UsuarioAutorizado[];
  historialAuditoria?: HistorialAuditoriaItem[];
}
