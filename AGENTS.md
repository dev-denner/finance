# AGENTS.md — regras do repositório Finance

> Lido por todos os agentes. Comandos reais do projeto; não inventar scripts.
>
> **Antes de começar, leia `docs/HANDOFF.md`**: estado das branches, decisões já tomadas com o usuário, o que falta e as armadilhas conhecidas (migrações, drizzle-kit, better-sqlite3).

## Stack

- Linguagem: TypeScript (strict)
- Runtime/dev: Node 20+ (testado com Node 24) · npm (workspaces)
- Framework: Fastify 5 (backend) · React 19 + Vite (frontend)
- Banco/ORM: SQLite (better-sqlite3) + Drizzle ORM
- Testes: Vitest
- Lint/format: tsc (typecheck) — sem ESLint/Prettier configurados

## Comandos (fonte da verdade)

| Etapa | Comando |
|---|---|
| instalar | `npm install` |
| typecheck (server) | `npm run build -w server` (tsc) |
| typecheck (client) | `npm run build -w client` (tsc) |
| typecheck (all) | `npm run build` |
| unit | `npm test` |
| unit (watch) | `npm run test:watch` |
| build | `npm run build` |
| build (Worker, sem publicar) | `npm run build:worker` |
| smoke (Worker no emulador) | `npm run smoke:worker` |
| dev | `npm run dev` |
| db:generate | `npm run db:generate` |
| db:migrate | `npm run db:migrate` |
| db:backup | `npm run db:backup` |
| db:reset:data | `npm run db:reset:data` |
| db:reset:all | `npm run db:reset:all` |
| db:restore | `npm run db:restore` |
| reminders:run | `npm run reminders:run` |
| smoke do Worker | `npm run smoke:worker` (depois de `npm run build`) |
| empacotar o Worker sem publicar | `npm run build:worker` |

## Gate de qualidade

1. `npm run build` sem erro (server + client)
2. `npm test` verde (Vitest)
3. nenhuma regressão vs baseline (732 testes: 600 no server + 132 no client)
4. sem `console.log`, `debugger`, `.only`, `.skip`
5. nenhuma variável de ambiente nova sem entrada no README
6. sem segredo, token ou PII em código, log ou teste
7. docs atualizadas se o comportamento público mudou

## Convenções

- TypeScript strict; `any` novo exige justificativa em comentário.
- Validação de entrada com Zod na fronteira (route handler).
- Erros: `HttpError` tipado — nunca `catch {}` mudo.
- Nome de arquivo: `kebab-case.ts`/`.tsx`; componente: `PascalCase.tsx`.
- Teste ao lado do arquivo (`x.test.ts`); e2e não configurado.
- Imports relativos (sem alias `@/`).

## Git

- Conventional Commits com Gitmoji: `<gitmoji> <type>(<scope>): <resumo>`.
- Branch: `feat/`, `fix/`, `chore/` + slug curto, **criada a partir da `develop`** atualizada.
- `develop` é a branch de integração (e a branch padrão no GitHub): todo PR vai para a `develop`, inclusive os empilhados. O `master` só recebe a `develop` por um PR de release, aberto quando um módulo é concluído; o merge da release é do usuário.
- Publicação (GitHub Actions, `.github/workflows/deploy.yml`): `feat/*` → PR → `develop` (publica o **teste**) → PR de release → `master` (publica a **produção**). Não publicar à mão com `wrangler deploy`. Roteiro no README.
- Depois do merge, o GitHub apaga a branch remota do PR; apague também a local. Commits que não serão mesclados, mas que valem guardar, viram tag local `archive/<branch>`.
- Commit atômico após os gates de qualidade. Um commit local **não** conclui a entrega remota.
- Depois de commitar, informe branch, upstream, commits à frente/atrás e peça autorização explícita para publicar. Sem essa autorização, não execute `git push`.
- Com autorização explícita do usuário para a branch atual, publique somente essa branch e confirme o resultado no remoto. PR, merge, force push, `--no-verify` e rebase em branch compartilhada continuam exigindo autorização explícita e separada.

## Agentes

- O agente principal planeja, implementa e testa por padrão. Subagentes são usados apenas quando o trabalho for independente ou o risco justificar uma segunda análise.
- Revisão é necessária antes de commit somente para banco, dinheiro, concorrência, autenticação, integração externa ou quando solicitada.
- Não criar relatórios extensos, arquivos de evidência ou repetir suítes de teste sem mudança no diff. Teste focado durante a implementação; build e suíte completa uma vez antes de commit de código.

## Proibições

- Adicionar dependência sem aprovação.
- Alterar schema/migração sem backup prévio.
- Desabilitar teste ou `@ts-ignore` para ficar verde.
- Editar `.env`, lockfile alheio à mudança, ou arquivo gerado versionado.
- Commitar banco SQLite real, backups, dumps, CSV/Excel financeiros, `.env`, tokens, credenciais, `node_modules`, `dist`, `coverage`, logs.

## Estrutura

```
client/         SPA React (Vite)
  src/components/bills/  diálogos e chips da tela de contas a pagar
  src/lib/bills-view.ts  lógica de apresentação de contas (sem React)
server/
  drizzle/      migrações SQL + journal
  src/
    db/         schema, conexão, migrações, backup/reset/restore
    lib/        moeda, datas, normalização, parcelas
    routes/     endpoints Fastify
    services/   regras de negócio
      import/   Módulo 2: importação de movimentações (arquivo, mapeamento, linha, duplicidade, prévia, gravação)
      bills/    Módulo 1: recorrência, ocorrências, pagamentos, guards, consultas
  tests/        Vitest
docs/           análise, planos e referências visuais
package.json    scripts do monorepo (npm workspaces)
```
