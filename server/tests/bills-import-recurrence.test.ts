import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseHandle } from '../src/db/client';
import { importBills, parseRepeat, previewBillsImport } from '../src/services/bills-import';
import { deleteBill, deleteTemplate, listTemplates } from '../src/services/bills';
import { createTestDatabase, makeCsv } from './helpers';

let handle: DatabaseHandle;

beforeEach(() => {
  handle = createTestDatabase();
});

afterEach(() => handle.sqlite.close());

/** Dia 10 do mês que vem: dentro da janela de ocorrências qualquer que seja a data do teste. */
function nextMonthDay10(): { iso: string; br: string; plus: (months: number) => string } {
  const now = new Date();
  const index = now.getFullYear() * 12 + now.getMonth() + 1;
  const at = (offset: number) => {
    const total = index + offset;
    return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}-10`;
  };
  const iso = at(0);
  return { iso, br: `10/${iso.slice(5, 7)}/${iso.slice(0, 4)}`, plus: at };
}

const HEADER = 'Despesa;Valor;Vencimento;Situação;Categoria;Repetição';

describe('importação de contas — coluna Repetição', () => {
  it('lê frequência, intervalo, quantidade e último dia útil', () => {
    expect(parseRepeat('')).toEqual({ ok: true, value: null });
    expect(parseRepeat('Não')).toEqual({ ok: true, value: null });
    expect(parseRepeat('Mensal')).toEqual({ ok: true, value: { frequency: 'monthly', interval: 1, lastBusinessDay: false, occurrenceCount: null } });
    expect(parseRepeat('Trimestral 4x')).toEqual({ ok: true, value: { frequency: 'monthly', interval: 3, lastBusinessDay: false, occurrenceCount: 4 } });
    expect(parseRepeat('quinzenal, 6 vezes')).toEqual({ ok: true, value: { frequency: 'weekly', interval: 2, lastBusinessDay: false, occurrenceCount: 6 } });
    expect(parseRepeat('Mensal no último dia útil')).toEqual({ ok: true, value: { frequency: 'monthly', interval: 1, lastBusinessDay: true, occurrenceCount: null } });
    expect(parseRepeat('ANUAL x2')).toEqual({ ok: true, value: { frequency: 'yearly', interval: 1, lastBusinessDay: false, occurrenceCount: 2 } });
    expect(parseRepeat('diária')).toMatchObject({ ok: false, error: expect.stringContaining('Repetição inválida') });
    expect(parseRepeat('Mensal 0x')).toMatchObject({ ok: false, error: expect.stringContaining('1 a 600') });
    expect(parseRepeat('Anual, último dia útil')).toMatchObject({ ok: false, error: expect.stringContaining('último dia útil') });
  });

  it('a prévia mostra a regra; repetição inválida vira erro da linha e a situação é aceita', () => {
    const { br } = nextMonthDay10();
    const buffer = makeCsv(
      [
        `Aluguel;1.500,00;${br};;Moradia;Mensal 3x`,
        `IPVA;900,00;${br};PG;Transporte;Anual`,
        `Feira;80,00;${br};;Mercado;todo dia`,
        `Dentista;300,00;${br};;Saúde;`,
      ],
      HEADER,
    );
    const preview = previewBillsImport(handle.db, buffer, 'contas.csv');
    expect(preview.mapping.repeat).toBe(5);
    const [rent, ipva, market, dentist] = preview.rows;
    expect(rent.values.recurrence).toEqual({ frequency: 'monthly', interval: 1, lastBusinessDay: false, occurrenceCount: 3, label: 'Mensal, dia 10' });
    expect(rent.errors).toEqual([]);
    expect(ipva.errors).toEqual([]);
    expect(market.errors).toEqual([expect.stringContaining('Repetição inválida')]);
    expect(dentist.values.recurrence).toBeNull();
    expect(preview).toMatchObject({ validRows: 3, invalidRows: 1, duplicateRows: 0 });
    expect(preview.rows.map((row) => row.duplicate)).toEqual([false, false, false, false]);
  });

  it('importar cria a recorrência com as ocorrências e a conta avulsa ao lado', () => {
    const { br, plus } = nextMonthDay10();
    const buffer = makeCsv(
      [
        `Aluguel;1.500,00;${br};;Moradia;Mensal 3x`,
        `Dentista;300,00;${br};AG;Saúde;`,
      ],
      HEADER,
    );
    const summary = importBills(handle.db, buffer, 'contas.csv', { mapping: {} });
    expect(summary).toMatchObject({ importedRows: 2, createdTemplates: 1, invalidRows: 0 });

    const [template] = listTemplates(handle.db);
    expect(template).toMatchObject({ description: 'Aluguel', amountCents: 150000, occurrenceCount: 3, recurrenceLabel: 'Mensal, dia 10', startDate: plus(0) });
    const dates = (handle.sqlite.prepare('SELECT due_date AS d FROM scheduled_bills WHERE template_id = ? ORDER BY sequence').all(template.id) as { d: string }[]).map((row) => row.d);
    expect(dates).toEqual([plus(0), plus(1), plus(2)]);
    const loose = handle.sqlite.prepare("SELECT template_id AS t, scheduled_for AS s FROM scheduled_bills WHERE description = 'Dentista'").get() as { t: number | null; s: string };
    expect(loose).toEqual({ t: null, s: plus(0) });

    expect(previewBillsImport(handle.db, buffer, 'contas.csv').rows.map((row) => row.duplicate)).toEqual([true, true]);
    // Reimportar acusa a duplicidade pela primeira ocorrência e, pulando duplicadas, não cria outra recorrência.
    const again = importBills(handle.db, buffer, 'contas.csv', { mapping: {}, skipDuplicates: true });
    expect(again).toMatchObject({ importedRows: 0, skippedDuplicates: 2, duplicateRows: 2, createdTemplates: 0 });
    expect(listTemplates(handle.db)).toHaveLength(1);
  });

  it('excluir as ocorrências e a recorrência libera a reimportação', () => {
    const { br } = nextMonthDay10();
    const buffer = makeCsv([`Aluguel;1.500,00;${br};;Moradia;Mensal 3x`], HEADER);
    importBills(handle.db, buffer, 'contas.csv', { mapping: {} });
    const [template] = listTemplates(handle.db);
    const first = handle.sqlite.prepare('SELECT id FROM scheduled_bills WHERE sequence = 1').get() as { id: number };
    deleteBill(handle.db, first.id);

    // Série ainda existe: reimportar criaria outra igual.
    expect(previewBillsImport(handle.db, buffer, 'contas.csv').duplicateRows).toBe(1);

    deleteTemplate(handle.db, template.id);
    expect(handle.sqlite.prepare('SELECT COUNT(*) AS n FROM scheduled_bills').get()).toEqual({ n: 0 });
    expect(importBills(handle.db, buffer, 'contas.csv', { mapping: {}, skipDuplicates: true })).toMatchObject({ importedRows: 1, skippedDuplicates: 0 });
  });

  it('pulada que sobrou de uma recorrência já excluída não conta como duplicada', () => {
    const { br } = nextMonthDay10();
    const buffer = makeCsv([`Dentista;300,00;${br};;Saúde;`], HEADER);
    importBills(handle.db, buffer, 'contas.csv', { mapping: {} });
    handle.sqlite.prepare("UPDATE scheduled_bills SET state = 'skipped'").run();

    expect(previewBillsImport(handle.db, buffer, 'contas.csv').duplicateRows).toBe(0);
  });

  it('a situação de uma recorrência vale para a primeira ocorrência', () => {
    const { br, plus } = nextMonthDay10();
    const buffer = makeCsv(
      [`Aluguel;1.500,00;${br};PG;Moradia;Mensal 3x`, `Luz;200,00;${br};AG;Moradia;Mensal 2x`],
      HEADER,
    );
    expect(importBills(handle.db, buffer, 'contas.csv', { mapping: {} })).toMatchObject({ importedRows: 2, createdTemplates: 2 });
    const rows = handle.sqlite
      .prepare('SELECT description AS d, state, paid_cents AS paid, scheduled_for AS s FROM scheduled_bills ORDER BY description, sequence')
      .all();
    expect(rows).toEqual([
      { d: 'Aluguel', state: 'paid', paid: 150000, s: null },
      { d: 'Aluguel', state: 'open', paid: null, s: null },
      { d: 'Aluguel', state: 'open', paid: null, s: null },
      { d: 'Luz', state: 'open', paid: null, s: plus(0) },
      { d: 'Luz', state: 'open', paid: null, s: null },
    ]);
  });
});
