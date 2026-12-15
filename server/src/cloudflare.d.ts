/**
 * Tipos mínimos do runtime do Workers usados por `worker.ts`. O pacote
 * `@cloudflare/workers-types` redeclara `Request`/`Response` e briga com `@types/node`.
 */
declare module 'cloudflare:workers' {
  export interface DurableObjectState {
    /** Repassado ao `drizzle-orm/durable-sqlite`, que traz o próprio tipo. */
    readonly storage: unknown;
    blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
  }

  export abstract class DurableObject<Env = unknown> {
    protected readonly ctx: DurableObjectState;
    protected readonly env: Env;
    constructor(ctx: DurableObjectState, env: Env);
  }
}

declare module 'cloudflare:node' {
  /** Entrega a requisição ao `node:http` que escuta `port` dentro do isolate. */
  export function handleAsNodeRequest(port: number, request: Request): Promise<Response>;
}

declare module '*.sql' {
  const text: string;
  export default text;
}

declare module 'pdfjs-dist/legacy/build/pdf.worker.mjs';
