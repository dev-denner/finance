import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import type { DatabaseHandle } from '../src/db/client';
import { createLookup, listLookups, renameLookup } from '../src/services/lookups';
import { createTestDatabase } from './helpers';

let handle: DatabaseHandle;

beforeEach(() => {
  handle = createTestDatabase();
});

afterEach(() => {
  handle.sqlite.close();
});

const make = (name: string, account: Parameters<typeof createLookup>[6], balanceType?: 'credit' | 'debit' | 'wallet' | 'unclassified') =>
  createLookup(handle.db, 'payment', name, null, null, balanceType, account);

describe('dados da conta', () => {
  it('deriva balance_type do tipo da conta', () => {
    expect(make('CC Nubank Denner', { accountType: 'credit_card' }).balanceType).toBe('credit');
    expect(make('CD Nubank Denner', { accountType: 'checking' }).balanceType).toBe('debit');
    expect(make('Poup Nubank', { accountType: 'savings' }).balanceType).toBe('debit');
    expect(make('VR Denner', { accountType: 'benefit_card' }).balanceType).toBe('wallet');
    expect(make('Dinheiro', { accountType: 'cash' }).balanceType).toBe('wallet');
  });

  it('mantém balance_type em conta não classificada', () => {
    const account = make('Carteira X', { accountType: 'unclassified' }, 'wallet');
    expect(account.accountType).toBe('unclassified');
    expect(account.balanceType).toBe('wallet');
  });

  it('cliente antigo: só balanceType continua valendo', () => {
    expect(make('A', undefined, 'credit').accountType).toBe('credit_card');
    expect(make('B', undefined, 'debit').accountType).toBe('checking');
    expect(make('C', undefined, 'wallet').accountType).toBe('unclassified');
  });

  it('renomear sem campos de conta preserva tudo', () => {
    const card = make('CC Inter Denner', {
      accountType: 'credit_card', institution: 'Inter', holder: 'Denner', lastDigits: '0042', closingDay: 5, dueDay: 12,
    });
    renameLookup(handle.db, 'payment', card.id, 'Outro nome', null, null, undefined);
    const stored = listLookups(handle.db, 'payment').find((item) => item.id === card.id)!;
    expect(stored).toMatchObject({
      name: 'Outro nome', accountType: 'credit_card', balanceType: 'credit', institution: 'Inter',
      holder: 'Denner', lastDigits: '0042', closingDay: 5, dueDay: 12,
    });
  });

  it('renomear com o mesmo balanceType não troca o tipo (benefit_card segue benefit_card)', () => {
    const vr = make('VR Denner', { accountType: 'benefit_card' });
    const renamed = renameLookup(handle.db, 'payment', vr.id, 'VR Jéssica', null, null, 'wallet');
    expect(renamed.accountType).toBe('benefit_card');
  });

  it('trocar cartão por conta corrente limpa fechamento e vencimento', () => {
    const card = make('CC Nubank Jéssica', { accountType: 'credit_card', closingDay: 5, dueDay: 12 });
    const changed = renameLookup(handle.db, 'payment', card.id, card.name, null, null, undefined, { accountType: 'checking' });
    expect(changed).toMatchObject({ accountType: 'checking', balanceType: 'debit', closingDay: null, dueDay: null });
  });

  it('valida final do cartão', () => {
    expect(make('A', { accountType: 'credit_card', lastDigits: '0042' }).lastDigits).toBe('0042');
    for (const bad of ['042', '12a4', '12345']) {
      expect(() => make(`F${bad}`, { accountType: 'credit_card', lastDigits: bad })).toThrow(/4 últimos dígitos/);
    }
  });

  it('valida dias do cartão', () => {
    expect(make('Dia31', { accountType: 'credit_card', closingDay: 31, dueDay: 31 }).dueDay).toBe(31);
    for (const day of [0, 32, 1.5]) {
      expect(() => make(`D${day}`, { accountType: 'credit_card', closingDay: day, dueDay: 10 })).toThrow();
    }
    expect(() => make('Meio', { accountType: 'credit_card', closingDay: 5 })).toThrow(/juntos/);
    expect(() => make('Corrente', { accountType: 'checking', closingDay: 5, dueDay: 10 })).toThrow(/só valem para cartão/);
  });

  it('duas contas do mesmo banco e titular com nomes diferentes convivem', () => {
    make('CD Nubank Denner', { accountType: 'checking', institution: 'Nubank', holder: 'Denner' });
    make('CC Nubank Denner', { accountType: 'credit_card', institution: 'Nubank', holder: 'Denner' });
    expect(() => make('cc nubank denner', { accountType: 'credit_card' })).toThrow(/já existe/i);
  });

  it('listLookups devolve os campos novos para formas de pagamento', () => {
    make('CC Inter DJC', { accountType: 'credit_card', institution: 'Inter', holder: 'DJC', lastDigits: '1234' });
    expect(listLookups(handle.db, 'payment')[0]).toMatchObject({
      accountType: 'credit_card', institution: 'Inter', holder: 'DJC', lastDigits: '1234', closingDay: null, dueDay: null,
    });
  });
});

describe('rota de formas de pagamento', () => {
  it('grava e devolve os campos da conta; rejeita valores inválidos', async () => {
    const app = await buildApp({ db: handle.db, logger: false });
    try {
      const ok = await app.inject({
        method: 'POST', url: '/api/payment-methods',
        payload: { name: 'CC Nubank Jéssica', accountType: 'credit_card', institution: 'Nubank', holder: 'Jéssica', lastDigits: '0042', closingDay: 5, dueDay: 12 },
      });
      expect(ok.statusCode).toBe(201);
      expect(ok.json()).toMatchObject({ accountType: 'credit_card', balanceType: 'credit', lastDigits: '0042', closingDay: 5, dueDay: 12 });

      const badDigits = await app.inject({ method: 'POST', url: '/api/payment-methods', payload: { name: 'X', accountType: 'credit_card', lastDigits: 'abc' } });
      expect(badDigits.statusCode).toBe(400);
      const badType = await app.inject({ method: 'POST', url: '/api/payment-methods', payload: { name: 'Y', accountType: 'foo' } });
      expect(badType.statusCode).toBe(400);
      const missing = await app.inject({ method: 'POST', url: '/api/payment-methods', payload: { name: 'Z' } });
      expect(missing.statusCode).toBe(400);
    } finally {
      await app.close();
    }
  });
});
