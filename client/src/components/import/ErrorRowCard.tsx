import {
Ban,Check,Pencil,Undo2,Wand2
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import type {
ImportField,PreviewRow,
RowSuggestion
} from '../../lib/types';
import { FIELD_CONFIG } from './fields';

export function ErrorRowCard({
  row,
  draft,
  valueFor,
  rejected,
  onDraftChange,
  onApply,
  onSuggestion,
  onCorrection,
  onToggleRejected,
}: {
  row: PreviewRow;
  draft: Partial<Record<ImportField, string>>;
  valueFor: (field: ImportField) => string;
  rejected: boolean;
  onDraftChange: (field: ImportField, value: string) => void;
  onApply: () => void;
  onSuggestion: (suggestion: RowSuggestion) => void;
  onCorrection: () => void;
  onToggleRejected: () => void;
}) {
  const fields = [...new Set(row.issues.map((issue) => issue.field))];
  const hasDraft = Object.keys(draft).length > 0;

  return (
    <div
      className={`rounded-xl border p-3 ${
        rejected
          ? 'border-ink-200 bg-ink-50/40 opacity-80 dark:border-ink-800 dark:bg-ink-900/40'
          : 'border-rose-200 bg-rose-50/20 dark:border-rose-900/50 dark:bg-rose-950/10'
      }`}
    >
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[12px] font-semibold text-ink-800 dark:text-ink-100">
            Linha {row.rowNumber} · {row.raw.description || 'Sem descrição'}
          </p>
          <ul className="mt-1 space-y-0.5">
            {row.issues.map((issue) => (
              <li
                key={`${issue.field}-${issue.message}`}
                className="text-[11px] text-rose-700 dark:text-rose-300"
              >
                • {issue.message}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="ghost" onClick={onCorrection}>
            <Pencil className="h-3 w-3" />
            Todos os campos
          </Button>
          {rejected ? (
            <Button size="sm" variant="secondary" onClick={onToggleRejected}>
              <Undo2 className="h-3 w-3" />
              Restaurar
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={onToggleRejected}>
              <Ban className="h-3 w-3" />
              Não importar
            </Button>
          )}
        </div>
      </div>

      {fields.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {fields.map((field) => {
            const config = FIELD_CONFIG.find((item) => item.field === field);
            return (
              <label key={field} className="block">
                <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wider text-ink-400">
                  {config?.label ?? field}
                </span>
                <input
                  className="input h-8 border-rose-300 bg-rose-50/60 text-[12px] focus:border-rose-500 dark:border-rose-800 dark:bg-rose-950/20"
                  value={valueFor(field)}
                  onChange={(event) => onDraftChange(field, event.target.value)}
                />
              </label>
            );
          })}
        </div>
      )}

      {row.suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wider text-ink-400">
            Sugestões:
          </span>
          {row.suggestions.map((suggestion) => (
            <button
              key={`${suggestion.number}-${suggestion.total}-${suggestion.label}`}
              type="button"
              onClick={() => onSuggestion(suggestion)}
              className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-800 transition hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
            >
              <Wand2 className="mr-1 inline h-3 w-3" />
              {suggestion.label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] text-ink-400">
          Linha original {row.rowNumber} · referência preservada
          {row.raw.installments ? ` · coluna Parcelas: ${row.raw.installments}` : ''}
        </p>
        <Button size="sm" variant="primary" onClick={onApply} disabled={!hasDraft}>
          <Check className="h-3 w-3" />
          Aplicar e revalidar
        </Button>
      </div>
    </div>
  );
}
