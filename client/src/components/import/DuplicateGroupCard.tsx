import {
useState
} from 'react';
import {
ChevronDown,Database,Pencil
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import {
formatBRL,
formatDateBR,
formatDateTimeBR,formatInstallments
} from '../../lib/format';
import type {
DuplicateCounterpart,PreviewRow
} from '../../lib/types';
import { sameText } from './review';

export type DuplicateFieldKey =
  | 'description'
  | 'dates'
  | 'amount'
  | 'payment'
  | 'category'
  | 'installments';

export const DUPLICATE_FIELDS: { key: DuplicateFieldKey; label: string }[] = [
  { key: 'description', label: 'Descrição' },
  { key: 'dates', label: 'Datas' },
  { key: 'amount', label: 'Valor' },
  { key: 'payment', label: 'Pagamento' },
  { key: 'category', label: 'Categoria' },
  { key: 'installments', label: 'Parcelas' },
];

export interface DuplicateGroup {
  key: string;
  kind: 'exact' | 'probable' | 'mixed';
  rows: PreviewRow[];
  existing: DuplicateCounterpart | null;
  reasons: string[];
}

export type DuplicateColumn =
  | { id: string; source: 'file'; row: PreviewRow }
  | { id: string; source: 'database'; counterpart: DuplicateCounterpart };

export function duplicateGroupSignature(rows: PreviewRow[]): string {
  const signatures: string[] = [];
  for (const row of rows) {
    const duplicate = row.duplicate;
    if (!duplicate) continue;
    signatures.push(
      [
        row.rowNumber,
        duplicate.kind,
        duplicate.source,
        duplicate.groupKey,
        duplicate.counterpartRowNumber ?? '',
        duplicate.counterpartTransactionId ?? '',
      ].join(':'),
    );
  }
  return signatures.sort().join('|');
}

export function fileDuplicateField(row: PreviewRow, field: DuplicateFieldKey): string {
  switch (field) {
    case 'description':
      return row.values.description || row.raw.description || '—';
    case 'dates': {
      const purchaseDate = row.values.purchaseDate
        ? formatDateBR(row.values.purchaseDate)
        : row.raw.purchaseDate || '—';
      const dueDate = row.values.dueDate
        ? formatDateBR(row.values.dueDate)
        : row.raw.dueDate || '—';
      return `${purchaseDate} · ${dueDate}`;
    }
    case 'amount':
      return row.values.amountCents !== null
        ? formatBRL(row.values.amountCents)
        : row.raw.amount || '—';
    case 'payment':
      return row.values.paymentMethod || row.raw.paymentMethod || '—';
    case 'category':
      return row.values.category || row.raw.category || '—';
    case 'installments':
      if (row.values.installmentNumber !== null || row.values.installmentTotal !== null) {
        return formatInstallments(
          row.values.installmentNumber,
          row.values.installmentTotal,
        );
      }
      return row.raw.installments || '—';
  }
}

export function databaseDuplicateField(
  counterpart: DuplicateCounterpart,
  field: DuplicateFieldKey,
): string {
  switch (field) {
    case 'description':
      return counterpart.description || '—';
    case 'dates':
      return `${formatDateBR(counterpart.purchaseDate)} · ${formatDateBR(counterpart.dueDate)}`;
    case 'amount':
      return formatBRL(counterpart.amountCents);
    case 'payment':
      return counterpart.paymentMethod || '—';
    case 'category':
      return counterpart.category || '—';
    case 'installments':
      return counterpart.installmentNumber !== null || counterpart.installmentTotal !== null
        ? formatInstallments(counterpart.installmentNumber, counterpart.installmentTotal)
        : '—';
  }
}

export function duplicateColumnValue(column: DuplicateColumn, field: DuplicateFieldKey): string {
  return column.source === 'file'
    ? fileDuplicateField(column.row, field)
    : databaseDuplicateField(column.counterpart, field);
}

export function decisionSummary(selected: number, ignored: number): string {
  const imported =
    selected === 0
      ? 'Nenhum registro será importado'
      : selected === 1
        ? '1 registro será importado'
        : `${selected} registros serão importados`;
  const skipped =
    ignored === 0
      ? 'nenhum será ignorado'
      : ignored === 1
        ? '1 será ignorado'
        : `${ignored} serão ignorados`;
  return `${imported}; ${skipped}.`;
}

export function DuplicateGroupCard({
  group,
  rejected,
  onInclude,
  onExclude,
  onIncludeOnly,
  onIncludeAll,
  onExcludeAll,
  onEdit,
}: {
  group: DuplicateGroup;
  rejected: Set<number>;
  onInclude: (rowNumber: number) => void;
  onExclude: (rowNumber: number) => void;
  onIncludeOnly: (rowNumbers: number[], chosen: number) => void;
  onIncludeAll: (rowNumbers: number[]) => void;
  onExcludeAll: (rowNumbers: number[]) => void;
  onEdit: (row: PreviewRow) => void;
}) {
  const [open, setOpen] = useState(true);
  const columns: DuplicateColumn[] = [
    ...(group.existing
      ? [
          {
            id: `db:${group.existing.transactionId ?? 'existing'}`,
            source: 'database' as const,
            counterpart: group.existing,
          },
        ]
      : []),
    ...group.rows.map((row) => ({
      id: `file:${row.rowNumber}`,
      source: 'file' as const,
      row,
    })),
  ];
  const rowNumbers = group.rows.map((row) => row.rowNumber);
  const selectedRows = group.rows.filter((row) => !rejected.has(row.rowNumber));
  const selectedCount = selectedRows.length;
  const ignoredCount = group.rows.length - selectedCount;
  const allSelected = group.rows.length > 0 && selectedCount === group.rows.length;
  const noneSelected = selectedCount === 0;
  const firstRowNumber = group.rows[0]?.rowNumber;
  const divergences = Object.fromEntries(
    DUPLICATE_FIELDS.map((field) => {
      const values = columns.map((column) => duplicateColumnValue(column, field.key));
      return [field.key, values.some((value) => !sameText(value, values[0]))];
    }),
  ) as Record<DuplicateFieldKey, boolean>;
  const hasDivergence = DUPLICATE_FIELDS.some((field) => divergences[field.key]);
  const kindLabel =
    group.kind === 'exact'
      ? 'Duplicidade exata'
      : group.kind === 'probable'
        ? 'Duplicidade provável'
        : 'Exata e provável';
  const kindClass =
    group.kind === 'exact'
      ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
      : group.kind === 'probable'
        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
        : 'bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300';

  return (
    <section
      aria-label={`Grupo de duplicidade com ${group.rows.length} linha(s) do arquivo${
        group.existing ? ' e 1 registro já cadastrado' : ''
      }`}
      className="overflow-hidden rounded-xl border border-ink-200 dark:border-ink-800"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-200 bg-ink-50/50 px-3 py-2.5 dark:border-ink-800 dark:bg-ink-950/20">
        <div className="flex min-w-0 items-start gap-2">
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            className="icon-btn mt-0.5 h-6 w-6 text-ink-400"
            aria-expanded={open}
            aria-label={open ? 'Recolher grupo de duplicidade' : 'Expandir grupo de duplicidade'}
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${open ? '' : '-rotate-90'}`}
            />
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`badge ${kindClass}`}>{kindLabel}</span>
              <span className="text-[11px] text-ink-500 dark:text-ink-400">
                {group.rows.length === 1
                  ? '1 linha do arquivo'
                  : `${group.rows.length} linhas do arquivo`}
                {group.existing ? ' · 1 já cadastrado' : ''}
              </span>
              {hasDivergence ? (
                <span className="badge bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                  Campos divergentes
                </span>
              ) : (
                <span className="badge bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                  Dados equivalentes
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[10px] text-ink-400" title={group.reasons.join(' ')}>
              {group.reasons.join(' · ')}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => firstRowNumber !== undefined && onIncludeOnly(rowNumbers, firstRowNumber)}
            disabled={firstRowNumber === undefined}
            title="Manter a primeira linha do arquivo e ignorar as demais"
          >
            Manter primeiro
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onIncludeAll(rowNumbers)}
            disabled={allSelected || group.rows.length === 0}
          >
            Importar todos
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onExcludeAll(rowNumbers)}
            disabled={noneSelected || group.rows.length === 0}
          >
            Ignorar todos
          </Button>
        </div>
      </div>

      {open && (
        <div
          className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
          tabIndex={0}
          role="region"
          aria-label={`Comparação de ${group.rows.length} linha(s) do arquivo${
            group.existing ? ' com registro já cadastrado' : ''
          }`}
        >
          <table
            className="w-full border-collapse"
            style={{ minWidth: `${150 + columns.length * 220}px` }}
          >
            <thead>
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 z-10 w-[150px] border-b border-r border-ink-200 bg-ink-50 px-3 py-2 text-left text-[10px] font-semibold uppercase tracking-wider text-ink-400 dark:border-ink-800 dark:bg-ink-900 dark:text-ink-400"
                >
                  Campo
                </th>
                {columns.map((column) => {
                  if (column.source === 'database') {
                    return (
                      <th
                        key={column.id}
                        scope="col"
                        className="min-w-[220px] border-b border-r border-ink-200 bg-emerald-50/40 px-3 py-2 text-left align-top dark:border-ink-800 dark:bg-emerald-950/20"
                      >
                        <div className="flex items-center gap-1.5">
                          <Database className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-[11px] font-semibold text-ink-800 dark:text-ink-100">
                            Já cadastrado
                          </span>
                        </div>
                        <p
                          className="mt-0.5 text-[10px] text-ink-400"
                          title={
                            column.counterpart.importedAt
                              ? `Importado em ${formatDateTimeBR(column.counterpart.importedAt)}`
                              : undefined
                          }
                        >
                          Origem: banco ·{' '}
                          {column.counterpart.transactionId !== null
                            ? `lançamento #${column.counterpart.transactionId}`
                            : 'registro existente'}
                          {column.counterpart.importBatchId !== null
                            ? ` · lote #${column.counterpart.importBatchId}`
                            : ''}
                        </p>
                        <p className="mt-0.5 text-[10px] text-ink-400">
                          Referência; não será importado.
                        </p>
                      </th>
                    );
                  }

                  const checked = !rejected.has(column.row.rowNumber);
                  return (
                    <th
                      key={column.id}
                      scope="col"
                      className="min-w-[220px] border-b border-r border-ink-200 bg-ink-50/60 px-3 py-2 text-left align-top dark:border-ink-800 dark:bg-ink-900/40"
                    >
                      <label className="flex cursor-pointer items-start gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) =>
                            event.target.checked
                              ? onInclude(column.row.rowNumber)
                              : onExclude(column.row.rowNumber)
                          }
                          className="mt-0.5 h-4 w-4 shrink-0 rounded border-ink-300 accent-blue-600"
                          aria-label={`Importar linha ${column.row.rowNumber}`}
                        />
                        <span className="min-w-0">
                          <span className="block text-[11px] font-semibold text-ink-800 dark:text-ink-100">
                            Linha {column.row.rowNumber}
                          </span>
                          <span className="block text-[10px] text-ink-400">Origem: arquivo</span>
                        </span>
                      </label>
                      <span
                        className={`badge mt-1 ${
                          checked
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'bg-ink-100 text-ink-500 dark:bg-ink-800 dark:text-ink-400'
                        }`}
                      >
                        {checked ? 'Importar' : 'Ignorar'}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {DUPLICATE_FIELDS.map((field) => {
                const divergent = divergences[field.key];
                return (
                  <tr key={field.key}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-b border-r border-ink-200 bg-white px-3 py-1.5 text-left text-[10px] font-medium uppercase tracking-wider text-ink-400 dark:border-ink-800 dark:bg-ink-900"
                    >
                      {field.label}
                    </th>
                    {columns.map((column) => (
                      <td
                        key={column.id}
                        className={`border-b border-r border-ink-200 px-3 py-1.5 text-[11px] dark:border-ink-800 ${
                          divergent
                            ? 'bg-amber-50/80 font-medium text-amber-900 dark:bg-amber-950/30 dark:text-amber-100'
                            : column.source === 'database'
                              ? 'bg-emerald-50/20 text-ink-500 dark:bg-emerald-950/10 dark:text-ink-400'
                              : 'text-ink-600 dark:text-ink-300'
                        }`}
                      >
                        {duplicateColumnValue(column, field.key)}
                      </td>
                    ))}
                  </tr>
                );
              })}
              <tr>
                <th
                  scope="row"
                  className="sticky left-0 z-10 border-r border-ink-200 bg-white px-3 py-2 text-left text-[10px] font-medium uppercase tracking-wider text-ink-400 dark:border-ink-800 dark:bg-ink-900"
                >
                  Ações
                </th>
                {columns.map((column) => (
                  <td
                    key={column.id}
                    className={`border-r border-ink-200 px-3 py-2 dark:border-ink-800 ${
                      column.source === 'database'
                        ? 'bg-emerald-50/20 dark:bg-emerald-950/10'
                        : ''
                    }`}
                  >
                    {column.source === 'file' ? (
                      <Button size="sm" variant="ghost" onClick={() => onEdit(column.row)}>
                        <Pencil className="h-3 w-3" />
                        Editar registro
                      </Button>
                    ) : (
                      <span className="text-[10px] text-ink-400">Somente referência</span>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-200 px-3 py-2 dark:border-ink-800">
        <p
          className={`text-[11px] font-medium ${
            selectedCount > 0
              ? 'text-emerald-700 dark:text-emerald-300'
              : 'text-amber-700 dark:text-amber-300'
          }`}
          aria-live="polite"
        >
          {decisionSummary(selectedCount, ignoredCount)}
        </p>
        <p className="text-[10px] text-ink-400">
          {group.existing
            ? 'O registro já cadastrado permanece e não é importado novamente.'
            : 'A seleção vale apenas para este grupo.'}
        </p>
      </div>
    </section>
  );
}
