import {
AlertTriangle,Ban,CheckCircle2,Copy
} from 'lucide-react';
import {
formatInstallments
} from '../../lib/format';
import type {
ImportField,PreviewRow
} from '../../lib/types';

export const MAX_FILE_SIZE = 25 * 1024 * 1024;

export type FilterTab = 'all' | 'valid' | 'duplicates' | 'errors' | 'transfers' | 'bills';

export function rowStatus(
  row: PreviewRow,
  rejected: Set<number>,
): { label: string; className: string; icon: typeof CheckCircle2 } {
  if (row.errors.length > 0) {
    return {
      label: 'Erro',
      className: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
      icon: AlertTriangle,
    };
  }
  if (row.duplicate) {
    const ignored = rejected.has(row.rowNumber);
    return {
      label: `${row.duplicate.kind === 'exact' ? 'Duplicada exata' : 'Duplicada provável'}${
        ignored ? ' · ignorada' : ''
      }`,
      className:
        row.duplicate.kind === 'exact'
          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
          : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300',
      icon: Copy,
    };
  }
  if (rejected.has(row.rowNumber)) {
    return {
      label: 'Ignorada',
      className: 'bg-ink-100 text-ink-500 dark:bg-ink-800 dark:text-ink-400',
      icon: Ban,
    };
  }
  return {
    label: 'Válida',
    className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
    icon: CheckCircle2,
  };
}

export function TabButton({
  active,
  label,
  count,
  tone,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  tone: 'ink' | 'emerald' | 'amber' | 'rose' | 'violet';
  onClick: () => void;
}) {
  const toneClasses = {
    ink: 'bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300',
    emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
    violet: 'bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300',
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition ${
        active
          ? 'bg-white text-ink-900 shadow-sm dark:bg-ink-800 dark:text-white'
          : 'text-ink-500 hover:text-ink-800 dark:text-ink-400 dark:hover:text-white'
      }`}
    >
      {label}
      <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${toneClasses}`}>{count}</span>
    </button>
  );
}

export function fieldInitialValue(row: PreviewRow, field: ImportField): string {
  if (field === 'installments') {
    if (row.values.installmentNumber !== null || row.values.installmentTotal !== null) {
      return formatInstallments(row.values.installmentNumber, row.values.installmentTotal);
    }
    return row.raw.installments ?? '';
  }
  if (field === 'description') return row.values.description || row.raw.description || '';
  if (field === 'paymentMethod') return row.values.paymentMethod || row.raw.paymentMethod || '';
  if (field === 'category') return row.values.category || row.raw.category || '';
  return row.raw[field] ?? '';
}

export function sameText(left: unknown, right: unknown): boolean {
  return String(left ?? '').trim() === String(right ?? '').trim();
}
