import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, runMigrations, type DatabaseHandle } from '../src/db/client';

const realMigrations = path.resolve(__dirname, '../drizzle');
const LEGACY_TAG = '0021_bill_barcode_and_attachments';

let tempRoot: string;

beforeEach(() => {
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'finance-accounts-migration-'));
});

afterEach(() => {
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

/** Pasta de migrações truncada no último estado anterior à 0022. */
function legacyMigrationsFolder(): string {
  const folder = path.join(tempRoot, 'drizzle');
  fs.mkdirSync(path.join(folder, 'meta'), { recursive: true });
  const journal = JSON.parse(
    fs.readFileSync(path.join(realMigrations, 'meta/_journal.json'), 'utf8'),
  ) as { entries: { tag: string }[] };
  const index = journal.entries.findIndex((entry) => entry.tag === LEGACY_TAG);
  expect(index).toBeGreaterThan(0);
  const entries = journal.entries.slice(0, index + 1);
  for (const entry of entries) {
    fs.copyFileSync(path.join(realMigrations, `${entry.tag}.sql`), path.join(folder, `${entry.tag}.sql`));
  }
  fs.writeFileSync(path.join(folder, 'meta/_journal.json'), JSON.stringify({ ...journal, entries }, null, 2));
  return folder;
}

function openMigratedDatabase(): DatabaseHandle {
  const handle = createDatabase(':memory:');
  runMigrations(handle);
  return handle;
}

describe('migração 0022 — dados da conta', () => {
  it('preenche account_type a partir de balance_type e preserva ids e nomes', () => {
    const handle = createDatabase(':memory:');
    try {
      migrate(handle.db, { migrationsFolder: legacyMigrationsFolder() });
      const insert = handle.sqlite.prepare(
        'INSERT INTO payment_methods (name, normalized_name, balance_type) VALUES (?, ?, ?)',
      );
      insert.run('Cartao A', 'cartao a', 'credit');
      insert.run('Conta B', 'conta b', 'debit');
      insert.run('Vale C', 'vale c', 'wallet');
      insert.run('Outra D', 'outra d', 'unclassified');

      runMigrations(handle);

      const rows = handle.sqlite
        .prepare('SELECT id, name, balance_type AS balanceType, account_type AS accountType FROM payment_methods ORDER BY id')
        .all();
      expect(rows).toEqual([
        { id: 1, name: 'Cartao A', balanceType: 'credit', accountType: 'credit_card' },
        { id: 2, name: 'Conta B', balanceType: 'debit', accountType: 'checking' },
        { id: 3, name: 'Vale C', balanceType: 'wallet', accountType: 'unclassified' },
        { id: 4, name: 'Outra D', balanceType: 'unclassified', accountType: 'unclassified' },
      ]);
    } finally {
      handle.sqlite.close();
    }
  });

  it('rejeita dias de fechamento em conta que não é cartão', () => {
    const handle = openMigratedDatabase();
    try {
      const insert = (type: string, closing: number | null, due: number | null, name: string) =>
        handle.sqlite
          .prepare('INSERT INTO payment_methods (name, normalized_name, account_type, closing_day, due_day) VALUES (?, ?, ?, ?, ?)')
          .run(name, name, type, closing, due);
      expect(() => insert('checking', 5, 12, 'a')).toThrow(/CHECK/i);
      expect(() => insert('credit_card', 5, 12, 'b')).not.toThrow();
      expect(() => insert('credit_card', 0, 12, 'c')).toThrow(/CHECK/i);
      expect(() => insert('credit_card', 5, 32, 'd')).toThrow(/CHECK/i);
      expect(() => insert('credit_card', 31, 31, 'e')).not.toThrow();
    } finally {
      handle.sqlite.close();
    }
  });

  it('rejeita final de cartão fora do padrão', () => {
    const handle = openMigratedDatabase();
    try {
      const insert = (digits: string, name: string) =>
        handle.sqlite
          .prepare('INSERT INTO payment_methods (name, normalized_name, last_digits) VALUES (?, ?, ?)')
          .run(name, name, digits);
      expect(() => insert('0042', 'a')).not.toThrow();
      expect(() => insert('042', 'b')).toThrow(/CHECK/i);
      expect(() => insert('12a4', 'c')).toThrow(/CHECK/i);
      expect(() => insert('12345', 'd')).toThrow(/CHECK/i);
    } finally {
      handle.sqlite.close();
    }
  });

  it('rejeita account_type desconhecido', () => {
    const handle = openMigratedDatabase();
    try {
      expect(() =>
        handle.sqlite
          .prepare("INSERT INTO payment_methods (name, normalized_name, account_type) VALUES ('x', 'x', 'foo')")
          .run(),
      ).toThrow(/CHECK/i);
    } finally {
      handle.sqlite.close();
    }
  });
});
