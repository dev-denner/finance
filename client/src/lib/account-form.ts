import type { AccountInput, AccountType, Lookup } from './types';

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conta corrente',
  savings: 'Poupança',
  credit_card: 'Cartão de crédito',
  benefit_card: 'Cartão benefício (VR/VA)',
  cash: 'Dinheiro ou carteira',
  unclassified: 'Não classificada',
};

export interface AccountFormValue {
  accountType: AccountType;
  institution: string;
  holder: string;
  lastDigits: string;
  closingDay: string;
  dueDay: string;
}

export const EMPTY_ACCOUNT_FORM: AccountFormValue = {
  accountType: 'unclassified', institution: '', holder: '', lastDigits: '', closingDay: '', dueDay: '',
};

export function accountFormFrom(item: Lookup): AccountFormValue {
  return {
    accountType: item.accountType ?? 'unclassified',
    institution: item.institution ?? '',
    holder: item.holder ?? '',
    lastDigits: item.lastDigits ?? '',
    closingDay: item.closingDay == null ? '' : String(item.closingDay),
    dueDay: item.dueDay == null ? '' : String(item.dueDay),
  };
}

const text = (value: string) => value.trim() || null;
const day = (value: string) => (value.trim() ? Number(value) : null);

export function accountInputFrom(form: AccountFormValue): AccountInput {
  const isCard = form.accountType === 'credit_card';
  return {
    accountType: form.accountType,
    institution: text(form.institution),
    holder: text(form.holder),
    lastDigits: text(form.lastDigits),
    // Os campos de dias ficam ocultos fora de cartão, mas guardam o valor digitado.
    closingDay: isCard ? day(form.closingDay) : null,
    dueDay: isCard ? day(form.dueDay) : null,
  };
}

/** Linha de resumo da conta na lista; vazia quando não há nada a mostrar. */
export function describeAccount(item: Lookup): string {
  const type = item.accountType && item.accountType !== 'unclassified' ? ACCOUNT_TYPE_LABELS[item.accountType] : null;
  const days = item.closingDay != null && item.dueDay != null ? [`fecha dia ${item.closingDay}`, `vence dia ${item.dueDay}`] : [];
  return [type, item.institution, item.holder, item.lastDigits ? `final ${item.lastDigits}` : null, ...days].filter(Boolean).join(' · ');
}
