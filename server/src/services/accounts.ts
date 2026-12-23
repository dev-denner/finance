import { badRequest } from '../lib/errors';

export type AccountType = 'checking' | 'savings' | 'credit_card' | 'benefit_card' | 'cash' | 'unclassified';
export type BalanceType = 'credit' | 'debit' | 'wallet' | 'unclassified';

export const ACCOUNT_TYPES: AccountType[] = ['checking', 'savings', 'credit_card', 'benefit_card', 'cash', 'unclassified'];

export interface AccountInput {
  accountType?: AccountType;
  institution?: string | null;
  holder?: string | null;
  lastDigits?: string | null;
  closingDay?: number | null;
  dueDay?: number | null;
}

export interface AccountFields {
  accountType: AccountType;
  balanceType: BalanceType;
  institution: string | null;
  holder: string | null;
  lastDigits: string | null;
  closingDay: number | null;
  dueDay: number | null;
}

const MAX_TEXT = 80;

/** `balance_type` implícito de cada tipo; `null` = o tipo não manda no saldo. */
function balanceTypeFor(accountType: AccountType): BalanceType | null {
  switch (accountType) {
    case 'credit_card': return 'credit';
    case 'checking':
    case 'savings': return 'debit';
    case 'benefit_card':
    case 'cash': return 'wallet';
    default: return null;
  }
}

function accountTypeFromBalance(balanceType: BalanceType): AccountType {
  if (balanceType === 'credit') return 'credit_card';
  if (balanceType === 'debit') return 'checking';
  return 'unclassified';
}

function resolveText(value: string | null | undefined, current: string | null, label: string): string | null {
  if (value === undefined) return current;
  const text = (value ?? '').trim();
  if (!text) return null;
  if (text.length > MAX_TEXT) throw badRequest(`${label} deve ter no máximo ${MAX_TEXT} caracteres.`);
  return text;
}

function checkDay(value: number): number {
  if (!Number.isInteger(value) || value < 1 || value > 31) {
    throw badRequest('Informe um dia entre 1 e 31.');
  }
  return value;
}

/** Valida e completa os dados de uma forma de pagamento; `current` é a linha gravada (ou `null` ao criar). */
export function resolveAccountFields(
  current: AccountFields | null,
  balanceType: BalanceType | undefined,
  input: AccountInput | undefined,
): AccountFields {
  const given = input ?? {};
  let accountType: AccountType;
  if (given.accountType !== undefined) {
    accountType = given.accountType;
  } else if (balanceType !== undefined && (!current || balanceTypeFor(current.accountType) !== balanceType)) {
    // Cliente antigo: só troca o tipo quando o saldo informado contradiz o tipo atual.
    accountType = accountTypeFromBalance(balanceType);
  } else {
    accountType = current?.accountType ?? 'unclassified';
  }

  const derived = balanceTypeFor(accountType);
  const resolvedBalance: BalanceType = derived ?? balanceType ?? current?.balanceType ?? 'unclassified';

  let lastDigits = current?.lastDigits ?? null;
  if (given.lastDigits !== undefined) {
    const text = (given.lastDigits ?? '').trim();
    if (!text) lastDigits = null;
    else if (/^\d{4}$/.test(text)) lastDigits = text;
    else throw badRequest('Informe os 4 últimos dígitos do cartão.');
  }

  let closingDay: number | null = null;
  let dueDay: number | null = null;
  if (accountType === 'credit_card') {
    closingDay = given.closingDay === undefined ? current?.closingDay ?? null : given.closingDay === null ? null : checkDay(given.closingDay);
    dueDay = given.dueDay === undefined ? current?.dueDay ?? null : given.dueDay === null ? null : checkDay(given.dueDay);
    if ((closingDay === null) !== (dueDay === null)) throw badRequest('Informe fechamento e vencimento juntos.');
  } else if (given.closingDay != null || given.dueDay != null) {
    throw badRequest('Fechamento e vencimento só valem para cartão de crédito.');
  }

  return {
    accountType,
    balanceType: resolvedBalance,
    institution: resolveText(given.institution, current?.institution ?? null, 'A instituição'),
    holder: resolveText(given.holder, current?.holder ?? null, 'O titular'),
    lastDigits,
    closingDay,
    dueDay,
  };
}
