import { formatNumber } from '../../lib/calculations';
import { CostingStatus } from '../../lib/financialAnalysis';

export function statusBadgeClass(status: CostingStatus): string {
  switch (status) {
    case 'Real':
      return 'bg-emerald-100 text-emerald-800 border-emerald-300';
    case 'Estimado':
      return 'bg-amber-100 text-amber-900 border-amber-300';
    case 'Incompleto':
      return 'bg-rose-100 text-rose-800 border-rose-300';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export function formatOptionalNumber(
  val: number | null | undefined,
  pendingLabel = 'Incompleto'
): string {
  if (val === null || val === undefined || isNaN(val)) return pendingLabel;
  return formatNumber(val);
}

export function formatDelta(val: number | null | undefined): string {
  if (val === null || val === undefined || isNaN(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${formatNumber(val)}`;
}
