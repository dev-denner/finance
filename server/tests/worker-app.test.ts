/** Ajustes do app para rodar no Worker (Durable Object). */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { buildApp } from '../src/app';
import { createTestDatabase } from './helpers';

describe('app no Worker', () => {
  it('responde 409 ao erro de restrição do SQLite do Durable Object, que não traz code', async () => {
    const app = await buildApp({ db: createTestDatabase().db });
    app.get('/api/boom', async () => {
      throw new Error('UNIQUE constraint failed: categories.name: SQLITE_CONSTRAINT');
    });
    app.get('/api/boom-cause', async () => {
      throw new Error('Failed query: insert ...', { cause: new Error('UNIQUE constraint failed: x') });
    });
    expect((await app.inject('/api/boom')).statusCode).toBe(409);
    expect((await app.inject('/api/boom-cause')).statusCode).toBe(409);
    await app.close();
  });

  it('registra o erro 500 sem os parâmetros nem trechos do corpo', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = await buildApp({ db: createTestDatabase().db, logServerErrors: true });
    app.get('/api/boom', async () => {
      throw new Error('Failed query: select ?\nparams: segredo', { cause: new Error('disco cheio') });
    });
    app.get('/api/json', async () => JSON.parse('segredo'));
    expect((await app.inject('/api/boom')).statusCode).toBe(500);
    expect((await app.inject('/api/json')).statusCode).toBe(500);
    expect(log.mock.calls).toEqual([['Error: Failed query: select ? | causa: Error: disco cheio'], ['SyntaxError']]);
    log.mockRestore();
    await app.close();
  });

  it('repassa pluginTimeout ao Fastify', async () => {
    const app = await buildApp({ db: createTestDatabase().db, pluginTimeout: 0 });
    expect(app.initialConfig.pluginTimeout).toBe(0);
    await app.close();
  });

  it('o Worker importa toda migração do journal', () => {
    const root = path.resolve(__dirname, '..');
    const journal = JSON.parse(fs.readFileSync(path.join(root, 'drizzle/meta/_journal.json'), 'utf8')) as {
      entries: { idx: number; tag: string }[];
    };
    const source = fs.readFileSync(path.join(root, 'src/worker-migrations.ts'), 'utf8');
    const imported = [...source.matchAll(/^import (m\d{4}) from '\.\.\/drizzle\/(.+)\.sql';$/gm)].map(
      ([, name, tag]) => `import ${name} from '../drizzle/${tag}.sql';`,
    );
    const expected = journal.entries.map(
      ({ idx, tag }) => `import m${String(idx).padStart(4, '0')} from '../drizzle/${tag}.sql';`,
    );
    expect(imported).toEqual(expected);
  });
});
