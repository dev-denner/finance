# Login e publicação na Cloudflare — desenho

Data: 2026-12-14 · Estado: aguardando aprovação

## Intenção

Usar o Finance pela internet sem que outra pessoa acesse os dados. Há um único usuário.

- `develop` publica o **teste**: `https://finance-teste.<conta>.workers.dev`.
- `master` publica a **produção**: `https://finance.djctecnologia.com.br`.
- Cada ambiente tem banco e segredos próprios.

Pronto quando: sem login nada da API responde com dados; existem os dois endereços; o fluxo de branches e PR está no `AGENTS.md` e no README.

## Abordagens consideradas

**Hospedagem** (escolha do usuário: Cloudflare)

| Opção | Custo da mudança |
|---|---|
| Cloudflare Workers + Durable Object (SQLite) | **escolhida**: consultas continuam síncronas, mesmo esquema |
| Vercel + Supabase (Postgres) | reescrever consultas, esquema, migrações e testes |
| Vercel + Turso | consultas assíncronas, serviço novo |
| Cloudflare D1 | sem transação interativa |

**Login** (proposta)

| Opção | Troca |
|---|---|
| **A. Login do próprio app** (proposta) | é o que foi pedido, funciona também no app local e é testado no repositório; é código de segurança que passamos a manter |
| B. Cloudflare Access na frente do app | quase sem código (código por e-mail, configurado no painel); só protege na Cloudflare e pode exigir dados de pagamento para ativar |

## Login

- Um usuário, só senha. `AUTH_PASSWORD_HASH` (scrypt, `node:crypto`) e `SESSION_SECRET` são segredos de cada ambiente. `npm run auth:hash` gera o hash; o usuário grava os segredos com `wrangler secret put`.
- Cookie assinado (HMAC), `HttpOnly`, `Secure`, `SameSite=Strict`, válido por 30 dias. Trocar o `SESSION_SECRET` encerra todas as sessões.
- Um `onRequest` em `buildApp` barra **todas** as rotas `/api/*`, menos `POST /api/auth/login`, `GET /api/auth/session` e `GET /api/health` (só responde `{ok:true}`). Um teste percorre as rotas registradas e exige 401, para rota nova não nascer aberta.
- 5 senhas erradas do mesmo IP bloqueiam por 15 minutos (contagem em memória).
- Tela de login no client; qualquer 401 leva a ela. Botão "Sair".
- Na Cloudflare, sem os dois segredos o app **recusa tudo**. No app local, sem eles continua sem login; se `HOST` não for local, o servidor não sobe.

## Execução na Cloudflare

Uma entrada nova (`server/src/worker.ts`) reaproveita `buildApp`. Um Durable Object único guarda o banco (`drizzle-orm/durable-sqlite`) e roda as migrações ao iniciar. O client vai como arquivos estáticos do Worker. O app local (`better-sqlite3`) e os testes continuam.

Ajustes encontrados no teste descartável:

1. Fastify montado no escopo global, com `pluginTimeout: 0` e `handleAsNodeRequest`.
2. `.run().changes` vem vazio: usar `.returning()`.
3. **Limite de 100 parâmetros por consulta**: a lista com 200 linhas falhou. Listas de ids passam como um único parâmetro (`json_each`) e inserções em lote são divididas.
4. `normalize_search` não existe: a busca sem acentos passa a filtrar os ids em JS.
5. Worker do `pdfjs-dist` carregado junto do app.
6. **Linha de até 2 MB**: o anexo passa a ter limite de 1,9 MB (hoje 10 MB), nos dois ambientes. Sem migração. Dividir em pedaços fica para depois, se fizer falta.

Verificação: `npm run smoke:worker` sobe o emulador e exercita mais de 100 itens por operação; entra no CI.

## Publicação

- `wrangler` como dependência de desenvolvimento (aprovada).
- Dois ambientes no `wrangler.jsonc`. Produção só pelo domínio próprio (`workers.dev` e URLs de prévia desligados). O DNS do domínio já está na Cloudflare e o subdomínio está livre.
- GitHub Actions publica depois de build e testes: push na `develop` → teste; push na `master` → produção. O token da Cloudflare é criado pelo usuário e guardado nos segredos do repositório.
- A primeira produção só sai no PR de release `develop` → `master`, com merge do usuário.
- O banco de produção começa vazio.

## Fora desta entrega

- Lembretes por e-mail na nuvem (continuam no app local).
- Consulta NFC-e pelo portal (precisa de Chrome; fica desligada).
- Vários usuários, recuperação de senha, segundo fator.
- Exportar ou restaurar o banco pela tela. **Risco:** na nuvem os comandos `db:backup` e `db:restore` não valem; resta a recuperação pontual de 30 dias da Cloudflare, que não testei.

## Entregas (PRs para a `develop`)

1. Login no servidor e no client, testado no app local.
2. Cloudflare: entrada do Worker, ajustes, smoke, publicação, `AGENTS.md` e README.

## Ainda não verificado

Limites de CPU e de inicialização num deploy real; rotas de compras/NFC-e e a tela no Worker; se o domínio está na mesma conta Cloudflare do Worker.
