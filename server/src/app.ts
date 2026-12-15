import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyMultipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import { ZodError } from 'zod';
import type { AppDatabase } from './db/client';
import { HttpError } from './lib/errors';
import { registerBillRoutes } from './routes/bills';
import { registerConsolidationRoutes } from './routes/consolidation';
import { registerImportRoutes } from './routes/imports';
import { registerInstallmentRoutes } from './routes/installments';
import { registerMetaRoutes } from './routes/meta';
import { registerPurchaseRoutes } from './routes/purchases';
import { isNfcePortalQueryEnabled } from './services/nfce-portal-config';
import { registerReconciliationRoutes } from './routes/reconciliation';
import { registerLookupRoutes, registerTransactionRoutes } from './routes/transactions';

export interface BuildAppOptions {
  db: AppDatabase;
  logger?: boolean;
  staticDir?: string;
  /** Consulta automática aos portais da SEFAZ; padrão: `NFCE_PORTAL_QUERY_ENABLED`. */
  nfcePortalQueryEnabled?: boolean;
  /** O Worker monta o app no escopo global e não pode esperar plugin com timer: usa 0. */
  pluginTimeout?: number;
  /** O Worker roda sem logger: liga o registro dos erros 500 no console. */
  logServerErrors?: boolean;
}

export async function buildApp(options: BuildAppOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: 25 * 1024 * 1024,
    ...(options.pluginTimeout !== undefined && { pluginTimeout: options.pluginTimeout }),
  });

  await app.register(fastifyMultipart, {
    limits: {
      fileSize: 25 * 1024 * 1024,
      files: 1,
      fields: 20,
    },
  });

  const nfcePortalQueryEnabled = options.nfcePortalQueryEnabled ?? isNfcePortalQueryEnabled();
  registerMetaRoutes(app, options.db, { nfcePortalQueryEnabled });
  registerPurchaseRoutes(app, options.db, { nfcePortalQueryEnabled });
  registerTransactionRoutes(app, options.db);
  registerLookupRoutes(app, options.db);
  registerBillRoutes(app, options.db);
  registerImportRoutes(app, options.db);
  registerConsolidationRoutes(app, options.db);
  registerReconciliationRoutes(app, options.db);
  registerInstallmentRoutes(app, options.db);

  if (options.staticDir && fs.existsSync(options.staticDir)) {
    await app.register(fastifyStatic, {
      root: options.staticDir,
      prefix: '/',
      wildcard: false,
    });

    app.setNotFoundHandler((request, reply) => {
      if (request.raw.url?.startsWith('/api/')) {
        return reply.status(404).send({ error: 'Rota não encontrada.' });
      }
      return reply.sendFile('index.html');
    });
  }

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) {
      return reply.status(error.statusCode).send({
        error: error.message,
        issues: error.issues,
      });
    }

    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: 'Dados inválidos.',
        issues: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    if ((error as { statusCode?: number }).statusCode === 413) {
      return reply.status(413).send({ error: 'Arquivo muito grande (limite de 25 MB).' });
    }

    if ((error as { code?: string }).code?.startsWith('SQLITE_CONSTRAINT') || isConstraintMessage(error)) {
      return reply.status(409).send({
        error: 'A operação viola uma restrição do banco de dados.',
      });
    }

    request.log.error(error);
    if (options.logServerErrors) console.error(describeError(error));
    return reply.status(500).send({ error: 'Erro interno ao processar a solicitação.' });
  });

  return app;
}

/** Nome e mensagem, sem dados da requisição: o Drizzle anexa os parâmetros e o JSON.parse cita o corpo. */
function describeError(error: unknown): string {
  if (!(error instanceof Error)) return 'Erro sem detalhes.';
  if (error.name === 'SyntaxError') return error.name;
  const message = error.message.split('\nparams:')[0];
  const cause = error.cause ? ` | causa: ${describeError(error.cause)}` : '';
  return `${error.name}: ${message}${cause}`;
}

/** O SQLite do Durable Object não preenche `code`: só a mensagem (às vezes na causa) diz a restrição. */
function isConstraintMessage(error: unknown): boolean {
  for (let current = error; current instanceof Error; current = current.cause) {
    if (current.message.includes('constraint failed')) return true;
  }
  return false;
}
