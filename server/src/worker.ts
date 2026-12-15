/**
 * Entrada do Cloudflare Worker. Confere o token do Access e entrega `/api/*` a
 * um Durable Object único, que guarda o banco SQLite. O resto é arquivo
 * estático do client (`wrangler.jsonc`). Sem lembretes nem consulta ao portal
 * da NFC-e: ficam no app local.
 */
import * as pdfjsWorker from 'pdfjs-dist/legacy/build/pdf.worker.mjs';
import { DurableObject, type DurableObjectState } from 'cloudflare:workers';
import { handleAsNodeRequest } from 'cloudflare:node';
import { drizzle } from 'drizzle-orm/durable-sqlite';
import { migrate } from 'drizzle-orm/durable-sqlite/migrator';
import { buildApp } from './app';
import type { AppDatabase } from './db/client';
import * as schema from './db/schema';
import { rejectRequest, type AccessEnv } from './lib/access';
import migrations from './worker-migrations';

interface Env extends AccessEnv {
  FINANCE: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
}

/** Porta do `node:http` virtual do isolate; não abre porta de verdade. */
const PORT = 8080;

// Sem worker thread no Workers: com o módulo em globalThis, o pdfjs roda no mesmo isolate.
(globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = pdfjsWorker;

// O app nasce no escopo global (o find-my-way usa `new Function`, proibido
// dentro de uma requisição), mas o banco só existe no construtor do Durable Object.
let database: AppDatabase | undefined;
const lazyDatabase = new Proxy({} as AppDatabase, {
  get(_target, key) {
    if (!database) throw new Error('Banco do Durable Object ainda não foi aberto.');
    const value: unknown = Reflect.get(database, key);
    return typeof value === 'function' ? value.bind(database) : value;
  },
});

const app = await buildApp({
  db: lazyDatabase,
  pluginTimeout: 0,
  nfcePortalQueryEnabled: false,
  logServerErrors: true,
});
await app.ready();
app.server.listen(PORT);

export class Finance extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      const db = drizzle(ctx.storage, { schema });
      await migrate(db, migrations);
      // Mesmo construtor de consultas síncrono do better-sqlite3; só o driver muda.
      database = db as unknown as AppDatabase;
    });
  }

  fetch(request: Request): Promise<Response> {
    return handleAsNodeRequest(PORT, request);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const rejected = await rejectRequest(request, env);
    if (rejected) return rejected;
    return env.FINANCE.get(env.FINANCE.idFromName('main')).fetch(request);
  },
};
