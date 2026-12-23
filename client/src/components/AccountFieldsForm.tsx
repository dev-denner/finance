import { Field } from './ui/Field';
import { ACCOUNT_TYPE_LABELS, type AccountFormValue } from '../lib/account-form';
import { suggestAccountName } from '../lib/account-name';
import type { AccountType } from '../lib/types';

interface Props {
  value: AccountFormValue;
  onChange: (value: AccountFormValue) => void;
  /** Titulares já usados, para sugestão. */
  holders: string[];
  onUseName: (name: string) => void;
}

/** Campos de tipo, instituição, titular, final do cartão e dias da fatura de uma forma de pagamento. */
export function AccountFieldsForm({ value, onChange, holders, onUseName }: Props) {
  const set = (patch: Partial<AccountFormValue>) => onChange({ ...value, ...patch });
  const suggestion = suggestAccountName(value);
  const isCard = value.accountType === 'credit_card';
  return (
    <div className="space-y-3">
      <Field label="Tipo da conta" hint="O tipo define o comportamento do saldo; o prefixo do nome não.">
        <select className="select" value={value.accountType} onChange={(event) => set({ accountType: event.target.value as AccountType })}>
          {(Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[]).map((type) => (
            <option key={type} value={type}>{ACCOUNT_TYPE_LABELS[type]}</option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Instituição">
          <input className="input" value={value.institution} maxLength={80} placeholder="Ex.: Nubank, Inter" onChange={(event) => set({ institution: event.target.value })} />
        </Field>
        <Field label="Titular">
          <input className="input" list="account-holders" value={value.holder} maxLength={80} placeholder="Ex.: Denner, Jéssica, DJC" onChange={(event) => set({ holder: event.target.value })} />
          <datalist id="account-holders">{holders.map((holder) => <option key={holder} value={holder} />)}</datalist>
        </Field>
      </div>
      <Field label="Final do cartão" hint="Opcional. 4 últimos dígitos.">
        <input className="input" inputMode="numeric" maxLength={4} value={value.lastDigits} placeholder="0000" onChange={(event) => set({ lastDigits: event.target.value.replace(/\D/g, '') })} />
      </Field>
      {isCard && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dia do fechamento">
            <input className="input" type="number" min={1} max={31} value={value.closingDay} onChange={(event) => set({ closingDay: event.target.value })} />
          </Field>
          <Field label="Dia do vencimento">
            <input className="input" type="number" min={1} max={31} value={value.dueDay} onChange={(event) => set({ dueDay: event.target.value })} />
          </Field>
        </div>
      )}
      <button type="button" className="text-[12px] font-medium text-blue-600 dark:text-blue-400 underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-ink-400 disabled:no-underline" disabled={!suggestion} onClick={() => suggestion && onUseName(suggestion)}>
        {suggestion ? `Usar nome sugerido: ${suggestion}` : 'Nome sugerido: escolha cartão de crédito, corrente ou poupança e a instituição'}
      </button>
    </div>
  );
}
