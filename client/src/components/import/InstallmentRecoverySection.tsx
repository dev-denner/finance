import {
ArrowRight,CheckCircle2,ListChecks,RefreshCw
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import {
formatDateBR,formatInstallments
} from '../../lib/format';
import type {
InstallmentRecoveryProposal
} from '../../lib/types';

export function InstallmentRecoverySection({
  proposals,
  selected,
  loading,
  applying,
  onLoad,
  onToggle,
  onSelectAll,
  onApply,
}: {
  proposals: InstallmentRecoveryProposal[] | null;
  selected: Set<number>;
  loading: boolean;
  applying: boolean;
  onLoad: () => void;
  onToggle: (id: number) => void;
  onSelectAll: () => void;
  onApply: () => void;
}) {
  const selectable = proposals?.filter((proposal) => !proposal.conflict) ?? [];
  const allSelected = selectable.length > 0 && selectable.every((p) => selected.has(p.transactionId));

  return (
    <div className="card mt-4 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-200 px-4 py-3 dark:border-ink-800">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-900 dark:text-white">
            <ListChecks className="h-4 w-4 text-blue-500" />
            Parcelas em lançamentos existentes
          </h2>
          <p className="mt-0.5 text-[11px] text-ink-400">
            Procura parcelas ausentes ou incompletas que possam ser recuperadas pela descrição.
            Nada é alterado sem confirmação.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onLoad} loading={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Verificar parcelas
        </Button>
      </div>

      {proposals === null ? (
        <p className="px-4 py-6 text-center text-[12px] text-ink-400">
          Use "Verificar parcelas" para analisar os lançamentos já gravados.
        </p>
      ) : proposals.length === 0 ? (
        <p className="px-4 py-6 text-center text-[12px] text-ink-400">
          Nenhuma parcela recuperável encontrada. Lançamentos sem informação na descrição não são
          alterados.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-200 bg-ink-50/50 px-4 py-2 dark:border-ink-800 dark:bg-ink-950/20">
            <label className="flex cursor-pointer items-center gap-2 text-[11px] font-medium text-ink-600 dark:text-ink-300">
              <input
                type="checkbox"
                className="h-3.5 w-3.5 rounded accent-blue-600"
                checked={allSelected}
                disabled={selectable.length === 0}
                onChange={onSelectAll}
              />
              Selecionar todas as correções sem conflito ({selectable.length})
            </label>
            <span className="text-[11px] text-ink-400">
              {selected.size} selecionada(s)
            </span>
          </div>
          <div className="max-h-[340px] space-y-2 overflow-auto p-3">
            {proposals.map((proposal) => (
              <div
                key={proposal.transactionId}
                className={`rounded-lg border p-2.5 ${
                  proposal.conflict
                    ? 'border-amber-200 bg-amber-50/40 dark:border-amber-900/50 dark:bg-amber-950/20'
                    : 'border-ink-200 dark:border-ink-800'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-3.5 w-3.5 rounded accent-blue-600"
                    checked={selected.has(proposal.transactionId)}
                    disabled={proposal.conflict}
                    onChange={() => onToggle(proposal.transactionId)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-[12px] font-medium text-ink-800 dark:text-ink-100">
                        {proposal.description}
                      </p>
                      {proposal.conflict && (
                        <span className="badge bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                          Conflito · revise manualmente
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-500 dark:text-ink-400">
                      Lançamento #{proposal.transactionId} · {formatDateBR(proposal.dueDate)} ·{' '}
                      atual:{' '}
                      {proposal.currentNumber !== null || proposal.currentTotal !== null
                        ? formatInstallments(
                            proposal.currentNumber,
                            proposal.currentTotal,
                          )
                        : 'sem parcelas'}{' '}
                      <ArrowRight className="inline h-3 w-3" /> proposto:{' '}
                      <strong className="text-ink-700 dark:text-ink-200">
                        {proposal.proposedNumber}/{proposal.proposedTotal}
                      </strong>
                    </p>
                    <p className="mt-0.5 text-[10px] text-ink-400">
                      {proposal.reason}
                      {proposal.previous
                        ? ` · valor anterior preservado: ${proposal.previous}`
                        : ' · sem valor anterior'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink-200 px-4 py-2.5 dark:border-ink-800">
            <p className="text-[10px] text-ink-400">
              A origem "descrição" e o valor anterior ficam registrados em cada lançamento.
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={onApply}
              loading={applying}
              disabled={selected.size === 0 || applying}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Aplicar {selected.size} correção(ões)
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
