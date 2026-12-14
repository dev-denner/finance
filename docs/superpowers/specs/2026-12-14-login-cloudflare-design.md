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

**Login** (escolha do usuário: Cloudflare Access)

| Opção | Troca |
|---|---|
| Login do próprio app (senha e cookie) | funciona também no app local; é código de segurança a manter |
| **Cloudflare Access na frente do app** | **escolhida**: sem tela nem senha no app, entrada por código enviado ao e-mail; só protege na Cloudflare |

## Login

- O Cloudflare Access protege os dois endereços inteiros (tela e API). A política libera só o e-mail do usuário, que é configurado no painel e não entra no repositório.
- O Worker também confere o token que o Access envia em cada requisição (`Cf-Access-Jwt-Assertion`: assinatura, emissor, público e validade, com `node:crypto`, sem dependência nova). Sem token válido, `/api/*` responde 401. Assim, um Access desligado ou mal configurado não expõe os dados.
- `ACCESS_TEAM_DOMAIN` e `ACCESS_AUD` são variáveis de cada ambiente. Sem elas, o Worker **recusa tudo**.
- Testes: token ausente, assinatura errada, público errado e vencido respondem 401; o válido passa. Um teste percorre as rotas registradas, para rota nova não nascer aberta.
- Sessão expirada: o client recebe o 401 e recarrega a página, o que leva de volta ao login do Access.
- O app local continua sem login, ouvindo só em `127.0.0.1`.
- **Passo do usuário, no painel:** ativar o Zero Trust (pode pedir dados de pagamento, mesmo no plano grátis), criar o Access para cada endereço e copiar o domínio do time e o público de cada um.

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
- Vários usuários e login no app local.
- Exportar ou restaurar o banco pela tela. **Risco:** na nuvem os comandos `db:backup` e `db:restore` não valem; resta a recuperação pontual de 30 dias da Cloudflare, que não testei.

## Entregas (PRs para a `develop`)

1. Cloudflare: entrada do Worker, conferência do token do Access, ajustes e smoke.
2. Publicação dos dois ambientes, `AGENTS.md` e README.

## Ainda não verificado

Limites de CPU e de inicialização num deploy real; rotas de compras/NFC-e e a tela no Worker; se o domínio está na mesma conta Cloudflare do Worker.
