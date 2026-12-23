import type { AccountType } from './types';

/** Nome no padrão do usuário: `CC <banco> <titular>` (cartão) ou `CD <banco> <titular>` (corrente, poupança). */
export function suggestAccountName(input: {
  accountType: AccountType;
  institution?: string | null;
  holder?: string | null;
}): string | null {
  const prefix = input.accountType === 'credit_card' ? 'CC' : input.accountType === 'checking' || input.accountType === 'savings' ? 'CD' : null;
  const institution = input.institution?.trim();
  if (!prefix || !institution) return null;
  return [prefix, institution, input.holder?.trim()].filter(Boolean).join(' ');
}
