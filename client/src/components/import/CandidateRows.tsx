import {
formatBRL,
formatDateBR
} from '../../lib/format';
import type {
BillDecision,
BillPaymentCandidate,TransferCandidate,
TransferDecision,
TransferParty
} from '../../lib/types';

export const DECISION_OPTIONS: { value: TransferDecision; label: string; active: string }[] = [
  {
    value: 'confirm',
    label: 'Confirmar',
    active: 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-600',
  },
  {
    value: 'reject',
    label: 'Rejeitar',
    active: 'bg-rose-600 text-white border-rose-600 hover:bg-rose-600',
  },
  {
    value: 'pending',
    label: 'Pendente',
    active: 'bg-ink-600 text-white border-ink-600 hover:bg-ink-600',
  },
];

export function defaultDecisions(candidates: TransferCandidate[]): Record<string, TransferDecision> {
  const decisions: Record<string, TransferDecision> = {};
  for (const candidate of candidates) {
    if (candidate.confidence === 'high' && !candidate.ambiguous) {
      decisions[candidate.key] = 'confirm';
    }
  }
  return decisions;
}

export function partiesConflict(left: TransferCandidate, right: TransferCandidate): boolean {
  const leftKeys = [left.outgoing.key, left.incoming.key];
  const rightKeys = [right.outgoing.key, right.incoming.key];
  return leftKeys.some((key) => rightKeys.includes(key));
}

export function PartyMini({ party, tone }: { party: TransferParty; tone: 'out' | 'in' }) {
  const outgoing = tone === 'out';
  return (
    <div
      className={`rounded-lg border px-3 py-2 ${
        outgoing
          ? 'border-rose-200 bg-rose-50/60 dark:border-rose-900/50 dark:bg-rose-950/20'
          : 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/20'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[10px] font-semibold uppercase tracking-wider ${
            outgoing ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {outgoing ? 'Saída' : 'Entrada'}
        </span>
        <span className="num text-[12px] font-semibold text-ink-800 dark:text-ink-100">
          {formatBRL(party.amountCents)}
        </span>
      </div>
      <p className="mt-0.5 truncate text-[12px] font-medium text-ink-700 dark:text-ink-200">
        {party.description}
      </p>
      <p className="mt-0.5 truncate text-[10px] text-ink-500 dark:text-ink-400">
        {formatDateBR(party.dueDate)} · {party.paymentMethod} ·{' '}
        {party.source === 'database' ? `Lançamento #${party.transactionId}` : `Linha ${party.rowNumber}`}
      </p>
    </div>
  );
}

export function BillCandidateRow({
  candidate,
  decision,
  onDecision,
}: {
  candidate: BillPaymentCandidate;
  decision: BillDecision;
  onDecision: (decision: BillDecision) => void;
}) {
  return (
    <div className="rounded-xl border border-ink-200 p-3 dark:border-ink-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`badge ${
              candidate.confidence === 'high'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300'
            }`}
          >
            {candidate.confidence === 'high' ? 'Alta confiança' : 'Possível pagamento'}
          </span>
          {candidate.ambiguous && (
            <span className="badge bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              Ambíguo
            </span>
          )}
        </div>
        <span className="text-[11px] text-ink-400">
          {candidate.dayDistance === 0 ? 'Mesmo dia do vencimento' : `${candidate.dayDistance} dia(s) do vencimento`}
        </span>
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <PartyMini party={candidate.party} tone="out" />
        {candidate.groupBills.length > 0 ? (
          <div className="rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 dark:border-blue-900/50 dark:bg-blue-950/20">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Boleto agrupado · {candidate.groupBills.length} contas
              </span>
              <span className="num text-[12px] font-semibold text-ink-800 dark:text-ink-100">
                {formatBRL(candidate.groupBills.reduce((sum, bill) => sum + bill.amountCents - bill.paidCents, 0))}
              </span>
            </div>
            <ul className="mt-1 space-y-0.5">
              {candidate.groupBills.map((bill) => (
                <li key={bill.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="min-w-0 truncate text-ink-700 dark:text-ink-200">
                    {bill.description}
                    <span className="ml-1 text-ink-400">vence {formatDateBR(bill.dueDate)}</span>
                  </span>
                  <span className="num shrink-0 text-ink-600 dark:text-ink-300">{formatBRL(bill.amountCents - bill.paidCents)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
        <div className="rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 dark:border-blue-900/50 dark:bg-blue-950/20">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Conta a pagar
            </span>
            <span className="num text-[12px] font-semibold text-ink-800 dark:text-ink-100">
              {formatBRL(candidate.bill.amountCents)}
            </span>
          </div>
          {candidate.bill.paidCents > 0 && (
            <p className="mt-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
              Já pago {formatBRL(candidate.bill.paidCents)} · falta{' '}
              {formatBRL(candidate.bill.amountCents - candidate.bill.paidCents)}
            </p>
          )}
          <p className="mt-0.5 truncate text-[12px] font-medium text-ink-700 dark:text-ink-200">
            {candidate.bill.description}
          </p>
          <p className="mt-0.5 truncate text-[10px] text-ink-500 dark:text-ink-400">
            Vence {formatDateBR(candidate.bill.dueDate)} · {candidate.bill.categoryName}
          </p>
        </div>
        )}
      </div>

      <ul className="mt-2 space-y-0.5">
        {candidate.reasons.map((reason) => (
          <li key={reason} className="text-[11px] text-ink-500 dark:text-ink-400">
            • {reason}
          </li>
        ))}
      </ul>

      <div className="mt-2.5 flex flex-wrap items-center justify-end gap-1.5">
        {DECISION_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={decision === option.value}
            onClick={() => onDecision(option.value)}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
              decision === option.value
                ? option.active
                : 'border-ink-200 text-ink-500 hover:bg-ink-50 dark:border-ink-700 dark:text-ink-400 dark:hover:bg-ink-800/50'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function TransferCandidateRow({
  candidate,
  decision,
  onDecision,
}: {
  candidate: TransferCandidate;
  decision: TransferDecision;
  onDecision: (decision: TransferDecision) => void;
}) {
  return (
    <div className="rounded-xl border border-ink-200 p-3 dark:border-ink-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span
            className={`badge ${
              candidate.confidence === 'high'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300'
            }`}
          >
            {candidate.confidence === 'high' ? 'Alta confiança' : 'Possível transferência'}
          </span>
          {candidate.ambiguous && (
            <span className="badge bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              Ambíguo
            </span>
          )}
        </div>
        <span className="text-[11px] text-ink-400">
          {candidate.dayDistance === 0
            ? 'Mesma data'
            : `${candidate.dayDistance} dia(s) de diferença`}
        </span>
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <PartyMini party={candidate.outgoing} tone="out" />
        <PartyMini party={candidate.incoming} tone="in" />
      </div>

      <ul className="mt-2 space-y-0.5">
        {candidate.reasons.map((reason) => (
          <li key={reason} className="text-[11px] text-ink-500 dark:text-ink-400">
            • {reason}
          </li>
        ))}
      </ul>

      <div className="mt-2.5 flex flex-wrap items-center justify-end gap-1.5">
        {DECISION_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onDecision(option.value)}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
              decision === option.value
                ? option.active
                : 'border-ink-200 text-ink-500 hover:bg-ink-50 dark:border-ink-700 dark:text-ink-400 dark:hover:bg-ink-800/50'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}
