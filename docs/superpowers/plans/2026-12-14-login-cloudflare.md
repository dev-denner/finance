# Login e publicação na Cloudflare — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar o Finance na Cloudflare (teste e produção) sem que a API responda a quem não passou pelo Cloudflare Access.

**Architecture:** O `fetch` do Worker confere o token do Access e só então repassa a requisição a um Durable Object único, que roda o mesmo `buildApp` sobre `drizzle-orm/durable-sqlite`. O client vai como assets do Worker. O app local e os testes continuam em `better-sqlite3`.

**Tech Stack:** TypeScript, Fastify 5, Drizzle, Vitest, Cloudflare Workers + Durable Objects, `wrangler`.

**Spec:** `docs/superpowers/specs/2026-12-14-login-cloudflare-design.md`. Código de referência que já rodou no emulador: `/tmp/claude-1000/s/235267523144/scratchpad/spike` (`worker.ts`, `wrangler.jsonc`, `migrations.js`, `stubs/`) e `spike-cloudflare.md` nas notas compartilhadas.

## Global Constraints

- Única dependência nova: `wrangler` (devDependency do `server`).
- Variáveis por ambiente: `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`. Sem elas o Worker recusa tudo. Toda variável nova entra no README.
- Teste: `finance-teste.<conta>.workers.dev`. Produção: só `finance.djctecnologia.com.br` (`workers_dev: false`, `preview_urls: false`).
- Anexo: máximo de `1_900_000` bytes, nos dois ambientes; mensagem "1,9 MB". Sem migração de esquema.
- Consulta NFC-e pelo portal desligada no Worker. Lembretes por e-mail só no app local.
- Nada de e-mail, token ou segredo no repositório. Sem `console.log`, `.only`, `.skip`.
- Antes de cada commit de código: `npm run build` e `npm test` (base: 601 server + 132 client). Commits em Gitmoji + Conventional Commits.
- Primeira vez no worktree: `npm install`.

## Review Focus

1. Entre 21h e 0h no Brasil o Worker (UTC) não pode virar o dia: vencimentos usam `America/Sao_Paulo` (Task 2).
2. Outro site não pode gravar usando o cookie do Access: POST com `Origin` de fora responde 403 (Task 1).
3. Violação de unicidade no Durable Object responde 409, não 500 (Task 4, smoke).
4. Importar ou editar em lote mais de 100 itens funciona (Tasks 2 e 4).
5. Busca "cafe" continua achando "Café", e `%`/`_` são texto literal (Task 2).

---

## PR 1 — app rodando na Cloudflare

### Task 1: Conferência do token do Access

**Files:** Create `server/src/lib/access.ts`; Test `server/tests/access.test.ts`

**Interfaces — Produces:**
- `interface AccessEnv { ACCESS_TEAM_DOMAIN?: string; ACCESS_AUD?: string }`
- `rejectRequest(request: Request, env: AccessEnv, fetchCerts?: typeof fetch): Promise<Response | null>` — `null` libera; senão a resposta 401 ou 403 (`{ error }` em JSON).

`ACCESS_TEAM_DOMAIN` é o host completo (`time.cloudflareaccess.com`). Chaves em `https://<host>/cdn-cgi/access/certs`, em cache no módulo e buscadas de novo quando o `kid` é desconhecido. Verificação com `node:crypto` (`createPublicKey` com JWK, `RSA-SHA256`); `alg` diferente de `RS256` é recusado; `iss` = `https://<host>`; `aud` contém `ACCESS_AUD`; `exp` obrigatório e no futuro. Token no cabeçalho `Cf-Access-Jwt-Assertion`.

- [ ] Escrever os testes, com um par RSA gerado no próprio teste e `fetchCerts` falso. Casos, todos sobre `/api/meta`: sem variáveis → 401; sem token → 401; assinatura de outra chave → 401; `alg: none` → 401; `iss` errado → 401; `aud` errado → 401; vencido → 401; válido → `null`; JWKS fora do ar → 401; POST válido com `Origin: https://outro.example` → 403; POST válido com a própria origem → `null`.
- [ ] `npx vitest run tests/access.test.ts -w server` falha por módulo inexistente.
- [ ] Implementar. O caminho não é consultado: tudo que chega ao Worker é conferido, então rota nova não nasce aberta (substitui o teste que percorreria as rotas).
- [ ] Testes passam; commit `✨ feat(server): verify Cloudflare Access token`.

### Task 2: Consultas compatíveis com o Durable Object

**Files:**
- Create: `server/src/db/sql.ts`; Test `server/tests/cloud-limits.test.ts`
- Modify: `services/{transfers,transactions,purchases,installment-recovery,reconciliation,lookups}.ts`, `services/bills/{dto,payments,guards,attachments,templates,queries}.ts`, `lib/dates.ts`

**Interfaces — Produces:**
- `inIds(column: AnyColumn, ids: readonly (number | string)[]): SQL` → `column in (select value from json_each(?))`
- `chunks<T>(rows: readonly T[], columnsPerRow: number): T[][]` — cada bloco usa no máximo 100 parâmetros.

- [ ] Escrever os testes. O teste embrulha `handle.sqlite.prepare` e lança erro quando o SQL tem mais de 100 `?` (o limite do Durable Object). Com 150 itens: listagem com `pageSize: 200`, `bulkUpdate`, `bulkDelete`, listagem de contas, importação de compra com 150 itens. Busca: "cafe" acha "Café da manhã"; "100%" não acha "1000". Data: com `vi.setSystemTime('2026-12-15T01:30:00Z')`, `todayIso()` é `'2026-12-14'`.
- [ ] Rodar e ver falhar.
- [ ] Trocar todo `inArray` com lista de ids por `inIds` (listas fixas de estados ficam); dividir com `chunks` as inserções de várias linhas; trocar `.run().changes` por `.returning(...).all().length`; a busca carrega `id` + descrição, filtra com `normalizeName(...).includes(search)` e usa `inIds`; ordenar categoria e forma de pagamento por `normalizedName`; `todayIso()` = `todayIsoInTimeZone('America/Sao_Paulo')`.
- [ ] `grep -rnE "\.changes\b|normalize_search\(" server/src` só mostra `bill-reminders.ts` (roda apenas no app local) e o registro em `db/client.ts`, que sai.
- [ ] `npm test` verde; commit `♻️ refactor(server): fit queries to Durable Object SQLite limits`.

### Task 3: Limite de anexo

**Files:** Modify `server/src/services/bills/attachments.ts`, `services/bills/boleto-reader.ts`, `client/src/components/bills/BoletoDialog.tsx`; Test `server/tests/bills-attachments.test.ts`

- [ ] Testes: 1_900_000 bytes entra; 1_900_001 responde 400 com "O anexo pode ter no máximo 1,9 MB.". Ver falhar.
- [ ] `MAX_ATTACHMENT_BYTES = 1_900_000`; atualizar as três mensagens e os testes que citam 10 MB. Anexos antigos maiores continuam legíveis no app local.
- [ ] `npm test` verde; commit `🐛 fix(bills): cap attachments at 1.9 MB`.

### Task 4: Entrada do Worker, smoke e CI

**Files:**
- Create: `server/src/worker.ts`, `server/src/cloudflare.d.ts`, `server/wrangler.jsonc`, `server/worker-stubs/`, `server/scripts/smoke-worker.mjs`
- Modify: `server/src/app.ts`, `server/package.json`, `package.json`, `.gitignore` (`.wrangler/`, `.dev.vars`), `.github/workflows/ci.yml`, `client/src/lib/api.ts`; Test `client/src/lib/api.test.ts`

**Interfaces — Consumes:** `rejectRequest(request, env)` (Task 1).
**Produces:** `BuildAppOptions.pluginTimeout?: number`; classe `Finance` (binding `FINANCE`); scripts `smoke:worker` e `build:worker` (`wrangler deploy --dry-run`).

- [ ] `npm install -D wrangler -w server`.
- [ ] `worker.ts`, a partir do spike: `default.fetch` faz `rejectRequest` antes de tocar no Durable Object; `run_worker_first: ["/api/*"]`; assets de `../client/dist` com `not_found_handling: "single-page-application"`; `new_sqlite_classes`; migrações importadas de `drizzle/*.sql` junto com `meta/_journal.json`; `pdfjsWorker` em `globalThis`; `nfcePortalQueryEnabled: false`. Os `.sql` novos precisam entrar sem editar o Worker à mão: um teste compara o journal com os imports.
- [ ] `app.ts`: repassar `pluginTimeout` ao Fastify; tratar como 409 o erro cuja mensagem contém `constraint failed`.
- [ ] Client: resposta 401 chama `window.location.reload()`, no máximo uma vez por minuto (`sessionStorage`), para não entrar em laço. Teste primeiro.
- [ ] `smoke-worker.mjs`: gera par RSA, serve o JWKS em localhost, sobe `wrangler dev` e verifica: sem token → 401; com token: `/api/meta` 200, categoria duplicada 409, importar 150 linhas, listar `pageSize=200`, alterar e excluir 150 em lote, buscar sem acento, anexar e ler boleto PDF, pagar em lote. Sai com código ≠ 0 na primeira falha. Para isso o `rejectRequest` aceita `ACCESS_CERTS_URL` **somente** quando o host da requisição é `localhost`/`127.0.0.1` (com teste na Task 1 de que é ignorado em outro host).
- [ ] CI: passo `npm run smoke:worker` depois de `npm test`.
- [ ] `npm run build`, `npm test`, `npm run smoke:worker` verdes; revisão de código (autenticação e banco); commit `✨ feat(deploy): run Finance on Cloudflare Workers`; push e PR para a `develop`.

## PR 2 — publicação e documentação

### Task 5: Dois ambientes, GitHub Actions e docs

**Files:** Modify `server/wrangler.jsonc`, `AGENTS.md`, `README.md`, `docs/HANDOFF.md`; Create `.github/workflows/deploy.yml`

- [ ] `wrangler.jsonc`: `env.test` (`name: finance-teste`, `workers_dev: true`) e `env.production` (`name: finance`, `routes: [{ pattern: "finance.djctecnologia.com.br", custom_domain: true }]`, `workers_dev: false`, `preview_urls: false`). `ACCESS_TEAM_DOMAIN` e `ACCESS_AUD` são segredos do Worker (`wrangler secret put`), não entram no arquivo. `npx wrangler deploy --dry-run --env test` e `--env production` passam.
- [ ] `deploy.yml`: em push na `develop` → `--env test`; na `master` → `--env production`; `npm ci`, build, test e smoke antes; `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` de `secrets`; `concurrency` por ambiente; sem os segredos o job avisa e termina sem publicar.
- [ ] README: publicação, endereços, as variáveis, o roteiro do painel (Zero Trust, um Access por endereço liberando só o e-mail do usuário, `wrangler secret put`, token no GitHub), limite de 1,9 MB e ausência de backup na nuvem. AGENTS.md: fluxo `feat/*` → PR → `develop` (teste) → PR de release → `master` (produção) e os comandos novos.
- [ ] Commit `👷 ci(deploy): publish test and production to Cloudflare`; push e PR para a `develop`.

## Depois dos merges (usuário, com roteiro do README)

Ativar o Zero Trust, criar os dois Access, gravar os segredos e o token; conferir que o endereço de teste sem login não devolve dados. Só então abrir o PR de release `develop` → `master`.
