/**
 * Limites do SQLite do Durable Object: no máximo 100 parâmetros por consulta e
 * nenhuma função SQL própria. O fuso do servidor lá é UTC.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseHandle } from '../src/db/client';
import { todayIso } from '../src/lib/dates';
import { payBillsWithOneTransaction } from '../src/services/bills/bulk';
import { createBill } from '../src/services/bills/occurrences';
import { unpayBill } from '../src/services/bills/payments';
import { listBills } from '../src/services/bills/queries';
import { applyInstallmentRecovery } from '../src/services/installment-recovery';
import { ensureLookup } from '../src/services/lookups';
import { getPurchase, importPurchase, updatePurchaseItemsCategory } from '../src/services/purchases';
import {
  bulkDeleteTransactions,
  bulkUpdateTransactions,
  listTransactions,
} from '../src/services/transactions';
import { createTestDatabase, seedTransaction } from './helpers';

const COUNT = 150;
const range = Array.from({ length: COUNT }, (_, index) => index);

describe('limites do Durable Object', () => {
  let handle: DatabaseHandle;

  beforeEach(() => {
    handle = createTestDatabase();
    const prepare = handle.sqlite.prepare.bind(handle.sqlite);
    handle.sqlite.prepare = ((source: string) => {
      const params = source.split('?').length - 1;
      if (params > 100) throw new Error(`too many SQL variables: ${params}`);
      return prepare(source);
    }) as typeof handle.sqlite.prepare;
  });

  afterEach(() => {
    vi.useRealTimers();
    handle.sqlite.close();
  });

  const seed = (description: string) =>
    seedTransaction(handle.db, { dueDate: '2026-01-10', amount: '-R$ 1,00', description }).id;

  it('lista, altera e exclui 150 lançamentos', () => {
    const ids = range.map((index) => seed(`Compra ${index} 1/3`));
    const list = listTransactions(handle.db, { pageSize: 200 });
    expect(list.rows).toHaveLength(COUNT);

    const other = ensureLookup(handle.db, 'payment', 'Dinheiro');
    expect(bulkUpdateTransactions(handle.db, ids, { paymentMethodId: other.id })).toBe(COUNT);
    expect(applyInstallmentRecovery(handle.db, ids).updated).toBe(COUNT);
    expect(bulkDeleteTransactions(handle.db, ids)).toBe(COUNT);
  });

  it('lista, paga em grupo e reabre 150 contas', () => {
    const category = ensureLookup(handle.db, 'category', 'Casa');
    const payment = ensureLookup(handle.db, 'payment', 'Pix');
    const ids = range.map(
      (index) =>
        createBill(handle.db, {
          description: `Conta ${index}`,
          amountCents: 100,
          dueDate: '2026-01-10',
          categoryId: category.id,
        }).id,
    );
    payBillsWithOneTransaction(handle.db, ids, { mode: 'transaction', paidAt: '2026-01-10', paymentMethodId: payment.id });
    expect(listBills(handle.db, 2026, 1).bills).toHaveLength(COUNT);
    expect(unpayBill(handle.db, ids[0]).state).toBe('open');
  });

  it('importa e categoriza uma compra com 150 itens', () => {
    const { id } = importPurchase(handle.db, {
      accessKey: '1'.repeat(44),
      supplierName: 'Mercado',
      supplierCnpj: '00000000000000',
      invoiceNumber: '1',
      series: '1',
      issuedAt: '2026-01-10T10:00:00',
      totalCents: COUNT * 100,
      invoiceDiscountCents: 0,
      paymentMethod: 'Pix',
      payments: range.slice(0, 20).map(() => ({ method: 'Pix', amountCents: 750 })),
      items: range.map((index) => ({
        description: `Item ${index}`,
        quantity: 1,
        unit: 'UN',
        unitPriceCents: 100,
        discountCents: 0,
        totalCents: 100,
      })),
    });
    const { items, payments } = getPurchase(handle.db, id);
    expect(items.map((item) => item.position)).toEqual(range.map((index) => index + 1));
    expect(payments).toHaveLength(20);
    const category = ensureLookup(handle.db, 'category', 'Casa');
    expect(updatePurchaseItemsCategory(handle.db, id, items.map((item) => item.id), category.id)).toEqual({ updated: COUNT });
  });

  it('busca sem diferenciar caixa/acentos e trata % como texto', () => {
    seed('Café da manhã');
    seed('Meta 1000');
    const search = (text: string) => listTransactions(handle.db, { search: text }).rows.map((row) => row.description);
    expect(search('cafe')).toEqual(['Café da manhã']);
    expect(search('100%')).toEqual([]);

    const category = ensureLookup(handle.db, 'category', 'Casa');
    for (const description of ['Café da manhã', 'Meta 1000']) {
      createBill(handle.db, { description, amountCents: 100, dueDate: '2026-01-10', categoryId: category.id });
    }
    const bills = (text: string) => listBills(handle.db, 2026, 1, { search: text }).bills.map((bill) => bill.description);
    expect(bills('cafe')).toEqual(['Café da manhã']);
    expect(bills('100%')).toEqual([]);
  });

  it('a busca só varre as descrições das linhas que passam nos outros filtros', () => {
    const wrapped = handle.sqlite.prepare;
    const statements: string[] = [];
    handle.sqlite.prepare = ((source: string) => {
      statements.push(source);
      return wrapped(source);
    }) as typeof handle.sqlite.prepare;
    listTransactions(handle.db, { year: 2026, month: 1, search: 'cafe' });
    const scan = statements.find((source) => source.startsWith('select "id", "description" from "transactions"'));
    expect(scan).toContain('"due_date" >= ?');
  });

  it('"hoje" é o de São Paulo mesmo com o servidor em UTC', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T01:30:00Z'));
    expect(todayIso()).toBe('2026-12-14');
  });
});
