import { describe, expect, it } from 'vitest';
import { accountFormFrom, accountInputFrom, describeAccount, EMPTY_ACCOUNT_FORM } from './account-form';
import type { Lookup } from './types';

const card = {
  id: 1, name: 'CC Nubank Denner', normalizedName: 'cc nubank denner', color: null, classification: null,
  accountType: 'credit_card', institution: 'Nubank', holder: 'Denner', lastDigits: '0042', closingDay: 5, dueDay: 12,
  usageCount: 0, createdAt: '2026-12-01',
} as Lookup;

describe('formulário de conta', () => {
  it('converte dias em número e vazio em null', () => {
    expect(accountInputFrom({ ...EMPTY_ACCOUNT_FORM, accountType: 'credit_card', closingDay: '5', dueDay: '12', lastDigits: '0042', institution: ' Inter ' })).toEqual({
      accountType: 'credit_card', institution: 'Inter', holder: null, lastDigits: '0042', closingDay: 5, dueDay: 12,
    });
    expect(accountInputFrom({ ...EMPTY_ACCOUNT_FORM, accountType: 'checking' })).toMatchObject({ lastDigits: null, closingDay: null, dueDay: null });
  });

  it('não envia fechamento e vencimento quando o tipo deixa de ser cartão de crédito', () => {
    expect(accountInputFrom({ ...EMPTY_ACCOUNT_FORM, accountType: 'checking', closingDay: '5', dueDay: '12' })).toMatchObject({ closingDay: null, dueDay: null });
  });

  it('carrega a conta existente no formulário', () => {
    expect(accountFormFrom(card)).toEqual({ accountType: 'credit_card', institution: 'Nubank', holder: 'Denner', lastDigits: '0042', closingDay: '5', dueDay: '12' });
  });

  it('descreve a conta para a lista', () => {
    expect(describeAccount(card)).toBe('Cartão de crédito · Nubank · Denner · final 0042 · fecha dia 5 · vence dia 12');
    expect(describeAccount({ ...card, accountType: 'unclassified', institution: null, holder: null, lastDigits: null, closingDay: null, dueDay: null })).toBe('');
  });
});
