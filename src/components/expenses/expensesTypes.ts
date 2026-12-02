import { CategoriaGasto, FormaPago } from '../../types';

export interface DisplayGastoRow {
  keyId: string;
  fecha: string;
  categoria: CategoriaGasto;
  concepto: string;
  subdetalle?: string;
  formaPago: FormaPago;
  importe: number;
  generadoPor?: 'Producción' | 'Reparto';
  loteId?: string;
  repartoId?: string;
  rawIds: string[];
  estadoRegistro?: 'Activo' | 'Anulado';
  referenciaDocumental?: string;
  usuarioResponsable?: string;
  modificadoPor?: string;
  anuladoPor?: string;
  motivoAnulacion?: string;
  fechaRegistro?: string;
  fechaModificacion?: string;
  fechaAnulacion?: string;
}

export const CATEGORIAS_LIST: CategoriaGasto[] = [
  'Materias Primas',
  'Materiales',
  'Limpieza',
  'Electricidad',
  'Salarios',
  'Otros',
];
