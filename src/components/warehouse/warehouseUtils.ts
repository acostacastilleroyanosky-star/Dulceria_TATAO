import { AlmacenItem } from '../../types';

export function parsePresentacion(presentacion: string): {
  factor: number;
  unidad: string;
  hasParsedFactorAndUnit: boolean;
} {
  const text = presentacion.trim();
  if (!text) {
    return { factor: 1, unidad: 'u', hasParsedFactorAndUnit: false };
  }

  const matches = [...text.matchAll(/(\d+(?:[.,]\d+)?)\s*([a-zA-ZáéíóúÁÉÍÓÚñÑüÜ]+)?/g)];
  const withUnit = [...matches].reverse().find((m) => m[2] && m[2].trim().length > 0);
  const chosen = withUnit || matches[matches.length - 1];

  if (chosen) {
    const num = parseFloat(chosen[1].replace(',', '.'));
    const factor = !isNaN(num) && num > 0 ? num : 1;
    const rawUnit = (chosen[2] || '').trim();
    const unidad = rawUnit || text;
    return {
      factor,
      unidad,
      hasParsedFactorAndUnit: Boolean(withUnit && !isNaN(num) && num > 0),
    };
  }

  return { factor: 1, unidad: text, hasParsedFactorAndUnit: false };
}

export function getItemPresentacionFactor(item: AlmacenItem): number {
  if (item.contenidoTotal && item.contenidoTotal > 0) return item.contenidoTotal;
  if (item.presentacion) {
    const parsed = parsePresentacion(item.presentacion);
    if (parsed.hasParsedFactorAndUnit) return parsed.factor;
  }
  return 1;
}
