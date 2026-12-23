# Contas PR 1 — tipo, instituição, titular, final do cartão, fechamento e vencimento

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada forma de pagamento (`payment_methods`) passa a ter tipo de conta, instituição, titular, final do cartão e, para cartão de crédito, dia de fechamento e de vencimento, com nome sugerido no padrão `CD/CC <banco> <titular>`.

**Architecture:** Colunas novas e aditivas em `payment_methods` (migração `0022`), uma função pura que resolve/valida os campos e deriva `balance_type` do tipo (`server/src/services/accounts.ts`), usada por `createLookup`/`renameLookup`; a rota e o cadastro (`LookupsPage`) passam os campos novos. O saldo e tudo que aponta para `payment_methods` não mudam.

**Tech Stack:** TypeScript strict, Fastify 5 + Zod, Drizzle + better-sqlite3, React 19, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-21-contas-e-fatura-design.md` (este plano cobre só o PR 1 da seção "Entrega em PRs"; PRs 2 a 4 terão planos próprios).

## Global Constraints

- Migração só aditiva (`ALTER TABLE ... ADD COLUMN` + `UPDATE`); nada de recriar tabela. Em produção a migração roda sozinha no Worker e não há backup pelo app.
- `npm run db:backup` **antes** de gerar a migração (AGENTS.md). O backup fica em `backups/` (ignorado pelo git); nunca commitar.
- Sem dependência nova. Sem `any` novo, `@ts-ignore`, `.only`/`.skip`, `console.log`.
- Dados de teste fictícios. Nenhum dado real do usuário no repositório.
- `balance_type` continua existindo e mandando no saldo. Com `account_type` diferente de `unclassified`, o servidor deriva `balance_type`: `credit_card`→`credit`; `checking`/`savings`→`debit`; `benefit_card`/`cash`→`wallet`. Com `unclassified`, `balance_type` é mantido como está.
- Tipos: `checking`, `savings`, `credit_card`, `benefit_card`, `cash`, `unclassified` (padrão). `closing_day`/`due_day`: 1 a 31, só `credit_card`. `last_digits`: exatamente 4 dígitos (texto, preserva zeros à esquerda).
- Nome sugerido: `CD <instituição> <titular>` (corrente, poupança) e `CC <instituição> <titular>` (cartão de crédito); editável; contas existentes mantêm o nome; a migração não interpreta nomes.
- Texto de tela em pt-BR, no estilo da `LookupsPage`.
- Conventional Commits com Gitmoji; rodapé `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Antes da Task 1, renomear a branch atual (que já tem o desenho e o plano, sobre a `develop` de 2026-12-21): `git branch -m feat/accounts-types`. PR para `develop`.

## Review Focus

1. Trocar um cartão com fechamento/vencimento para conta corrente: os dias devem ser limpos (senão o check do banco rejeita) — teste na Task 2.
2. Cliente antigo que manda só `balanceType` (testes atuais, `createLookup(..., 'wallet')`): continua funcionando e `account_type` fica coerente — Task 2.
3. Renomear sem enviar campos de conta não pode apagar tipo, titular, final nem dias — Task 2.
4. Final do cartão `0042` mantém o zero; `042`, `12a4` e `12345` são rejeitados — Task 2.
5. Dia 31 aceito; 0 e 32 rejeitados; só fechamento sem vencimento rejeitado — Task 2.

---

### Task 1: Migração 0022 e schema

**Files:**
- Modify: `server/src/db/schema.ts` (tabela `paymentMethods`)
- Create (gerado, depois ajustado à mão como a `0012`): `server/drizzle/0022_account_details.sql`, `server/drizzle/meta/0022_snapshot.json`; modify `server/drizzle/meta/_journal.json`
- Modify: `server/src/worker-migrations.ts`
- Test: `server/tests/accounts-migration.test.ts`

**Interfaces:**
- Produces: colunas de `payment_methods`: `account_type` (text not null default `'unclassified'`), `institution`, `holder`, `last_digits`, `closing_day`, `due_day` (integer/text nullable); no Drizzle `paymentMethods.accountType`, `.institution`, `.holder`, `.lastDigits`, `.closingDay`, `.dueDay`. O tipo `AccountType` vive em `services/accounts.ts` (Task 2); em `schema.ts` usar o literal union inline, como em `balanceType`.

- [ ] **Step 1: Backup.** Rodar `npm run db:backup`. Esperado: arquivo criado em `backups/`; `git status` não o lista.
- [ ] **Step 2: Escrever o teste da migração** em `server/tests/accounts-migration.test.ts`, no molde de `server/tests/bills-migration.test.ts` (pasta truncada até `0021_bill_barcode_and_attachments`, `migrate`, inserir dados, aplicar a `0022`). Casos:
  - `it('preenche account_type a partir de balance_type e preserva ids e nomes')`: antes da `0022` insere 4 formas (`credit`, `debit`, `wallet`, `unclassified`); depois: `account_type` = `credit_card`, `checking`, `unclassified`, `unclassified`; ids, `name` e `balance_type` iguais.
  - `it('rejeita dias de fechamento em conta que não é cartão')`: `INSERT` com `account_type='checking', closing_day=5` lança erro de CHECK; com `credit_card, closing_day=5, due_day=12` passa; `closing_day=0` e `32` lançam.
  - `it('rejeita final de cartão fora do padrão')`: `last_digits='0042'` passa; `'042'`, `'12a4'` lançam.
  - `it('rejeita account_type desconhecido')`.
- [ ] **Step 3: Rodar e ver falhar:** `npm test -w server -- accounts-migration` → falha (coluna não existe).
- [ ] **Step 4: Schema.** Em `paymentMethods` adicionar as colunas acima e, na lista de índices/checks, os checks (valores de `account_type`; `last_digits` com 4 dígitos; `closing_day`/`due_day` entre 1 e 31 e só quando `account_type = 'credit_card'`).
- [ ] **Step 5: Gerar a migração:** `npm run db:generate -w server -- --name account_details`. Abrir o `.sql`: se vier recriação de tabela (`__new_payment_methods`), **substituir o conteúdo** por `ALTER TABLE payment_methods ADD COLUMN ...` (um por coluna, com o CHECK inline, como em `0012_striped_meltdown.sql`, linha 35; `account_type` primeiro, pois os checks de dias o referenciam) seguido de `UPDATE payment_methods SET account_type = 'credit_card' WHERE balance_type = 'credit';` e `... = 'checking' WHERE balance_type = 'debit';`, separados por `--> statement-breakpoint`. O arquivo final não pode ter `DROP`, `CREATE TABLE` nem `PRAGMA`.
- [ ] **Step 6: Worker.** Em `server/src/worker-migrations.ts` adicionar `import m0022 from '../drizzle/0022_account_details.sql';` e a entrada na lista, no mesmo padrão das anteriores.
- [ ] **Step 7: Rodar:** `npm test -w server -- accounts-migration worker-app` → PASS (inclui "o Worker importa toda migração do journal").
- [ ] **Step 8: Commit** de `schema.ts`, `drizzle/`, `worker-migrations.ts` e o teste: `✨ feat(accounts): migration for account type, holder and card days`.

---

### Task 2: Regras de conta, serviço, validação e rota

**Files:**
- Create: `server/src/services/accounts.ts`
- Modify: `server/src/services/lookups.ts`, `server/src/routes/validation.ts`, `server/src/routes/transactions.ts`
- Test: `server/tests/accounts.test.ts`

**Interfaces:**
- Consumes: colunas da Task 1.
- Produces em `server/src/services/accounts.ts`:
  - `export type AccountType = 'checking' | 'savings' | 'credit_card' | 'benefit_card' | 'cash' | 'unclassified'`; `export const ACCOUNT_TYPES: AccountType[]`; `export type BalanceType = 'credit' | 'debit' | 'wallet' | 'unclassified'`.
  - `export interface AccountInput { accountType?: AccountType; institution?: string | null; holder?: string | null; lastDigits?: string | null; closingDay?: number | null; dueDay?: number | null }`
  - `export interface AccountFields { accountType: AccountType; balanceType: BalanceType; institution: string | null; holder: string | null; lastDigits: string | null; closingDay: number | null; dueDay: number | null }`
  - `export function resolveAccountFields(current: AccountFields | null, balanceType: BalanceType | undefined, input: AccountInput | undefined): AccountFields` — lança `badRequest` (de `lib/errors`) nas violações.
- Produces em `lookups.ts`: `LookupDto` ganha `accountType?`, `institution?`, `holder?`, `lastDigits?`, `closingDay?`, `dueDay?` (preenchidos só para `payment`); `createLookup(..., balanceType?, account?: AccountInput)` e `renameLookup(..., balanceType?, account?: AccountInput)` (parâmetro novo no fim; chamadas atuais seguem válidas).

Regras de `resolveAccountFields` (o implementador escreve o corpo):
1. `accountType`: `input.accountType` se vier; senão, se `balanceType` veio e (não há `current` ou o `balance_type` derivado do tipo atual difere do informado), `credit`→`credit_card`, `debit`→`checking`, demais→`unclassified`; senão mantém o do `current` (ou `unclassified`).
2. `balanceType`: se `accountType` ≠ `unclassified`, derivado do tipo (tabela das Global Constraints); se `unclassified`, o `balanceType` informado ou o do `current` ou `unclassified`.
3. `institution`, `holder`: `undefined` mantém; texto é aparado, vazio vira `null`, máximo 80 caracteres (senão `badRequest`).
4. `lastDigits`: `undefined` mantém; `null`/vazio → `null`; senão deve casar `/^\d{4}$/`, ou `badRequest('Informe os 4 últimos dígitos do cartão.')`.
5. `closingDay`/`dueDay`: se o tipo final não é `credit_card`, ficam `null`; mas se o `input` trouxe valor não nulo para um tipo que não é cartão → `badRequest('Fechamento e vencimento só valem para cartão de crédito.')`. Para `credit_card`: `undefined` mantém; valores inteiros de 1 a 31; ou os dois preenchidos ou os dois `null` (senão `badRequest('Informe fechamento e vencimento juntos.')`).

- [ ] **Step 1: Escrever `server/tests/accounts.test.ts`** (banco com `createTestDatabase()`; nomes fictícios). Casos, cada um com a asserção indicada:
  - `it('deriva balance_type do tipo da conta')`: criar `CC Nubank Denner` com `accountType:'credit_card'` → `balanceType === 'credit'`; `checking`/`savings` → `'debit'`; `benefit_card`/`cash` → `'wallet'`.
  - `it('mantém balance_type em conta não classificada')`: `accountType:'unclassified'` com `balanceType:'wallet'` → `'wallet'`.
  - `it('cliente antigo: só balanceType continua valendo')`: `createLookup(db,'payment','X',null,null,'credit')` → `accountType === 'credit_card'`; com `'wallet'` → `'unclassified'`.
  - `it('renomear sem campos de conta preserva tudo')`: criar cartão com instituição, titular, `lastDigits:'0042'`, `closingDay:5`, `dueDay:12`; `renameLookup(db,'payment',id,'Outro nome',null,null,undefined)` → todos os campos iguais; `listLookups` idem.
  - `it('trocar cartão por conta corrente limpa fechamento e vencimento')`: `renameLookup(..., undefined, { accountType:'checking' })` → `closingDay`/`dueDay` `null` e sem erro de CHECK.
  - `it('valida final do cartão')`: `'0042'` mantém `'0042'`; `'042'`, `'12a4'`, `'12345'` → lançam `/4 últimos dígitos/`.
  - `it('valida dias do cartão')`: 31 aceito; 0, 32, 1.5 lançam; só `closingDay` sem `dueDay` lança `/juntos/`; dias para `checking` lançam `/só valem para cartão/`.
  - `it('duas contas do mesmo banco e titular com nomes diferentes convivem')`: `CD Nubank Denner` e `CC Nubank Denner` criadas sem conflito; repetir o nome lança `/já existe/i`.
  - `it('listLookups devolve os campos novos para formas de pagamento')`.
  - Rota (`app.inject`, no molde de `server/tests/lookups.test.ts`/`transactions.test.ts` se já houver teste de rota de lookup; senão construir o app como em `bills-routes.test.ts`): `POST /api/payment-methods` com `{name, accountType:'credit_card', institution, holder, lastDigits:'0042', closingDay:5, dueDay:12}` → 201 com os campos; `lastDigits:'abc'` → 400; `accountType:'foo'` → 400.
- [ ] **Step 2: Rodar e ver falhar:** `npm test -w server -- accounts.test` → FAIL.
- [ ] **Step 3: Implementar `accounts.ts`** com as assinaturas e regras acima.
- [ ] **Step 4: `lookups.ts`.** `listLookups` (ramo `payment`) seleciona as colunas novas; `createLookup`/`renameLookup` chamam `resolveAccountFields` para `kind === 'payment'` (em `renameLookup`, `current` vem da linha lida) e gravam os campos resolvidos; a resposta traz os campos novos. Categoria não muda. Não alterar `deleteLookup`.
- [ ] **Step 5: Validação e rota.** Em `lookupWriteSchema` (`validation.ts`) acrescentar `accountType` (`z.enum` com os 6 valores, opcional), `institution` e `holder` (`z.string().max(80).nullable().optional()`), `lastDigits` (`z.string().nullable().optional()`; a regra dos 4 dígitos fica no serviço), `closingDay` e `dueDay` (`z.number().int().min(1).max(31).nullable().optional()`). Em `routes/transactions.ts`, nos handlers `POST` e `PATCH` de `payment`, passar o objeto de conta (os seis campos do `body`) como último argumento. A checagem atual "Selecione o tipo da conta" passa a aceitar `balanceType` **ou** `accountType`.
- [ ] **Step 6: Rodar:** `npm test -w server -- accounts lookups transfers transactions` → PASS (os testes antigos de `lookups`/`transfers`/`transactions` não podem mudar).
- [ ] **Step 7: Revisão** (regra do AGENTS.md: banco e dinheiro): ler o diff de `lookups.ts`/`accounts.ts` conferindo que `balance_type` nunca fica incoerente com `account_type` e que `deleteLookup` segue igual.
- [ ] **Step 8: Commit:** `✨ feat(accounts): account type, holder, card digits and closing/due days`.

---

### Task 3: Cadastro no cliente e nome sugerido

**Files:**
- Modify: `client/src/lib/types.ts` (`Lookup`), `client/src/lib/api.ts` (`createLookup`, `renameLookup`), `client/src/pages/LookupsPage.tsx`
- Create: `client/src/lib/account-name.ts`
- Test: `client/src/lib/account-name.test.ts`

**Interfaces:**
- Consumes: campos novos devolvidos por `/api/payment-methods` e `/api/meta`.
- Produces: `export type AccountType = ...` (mesmos 6 valores) e `Lookup` com `accountType?`, `institution?`, `holder?`, `lastDigits?`, `closingDay?`, `dueDay?`; `api.createLookup(kind, name, color?, classification?, balanceType?, account?: AccountInput)` e `api.renameLookup(kind, id, name, color?, classification?, balanceType?, account?: AccountInput)` (o `account` é espalhado no corpo JSON); `export function suggestAccountName(input: { accountType: AccountType; institution?: string | null; holder?: string | null }): string | null` em `account-name.ts`.

- [ ] **Step 1: Teste de `suggestAccountName`** em `account-name.test.ts`: `('credit_card','Nubank','Jéssica')` → `'CC Nubank Jéssica'`; `('checking','Inter','DJC')` → `'CD Inter DJC'`; `('savings','Nubank',null)` → `'CD Nubank'`; `('cash','Carteira','Denner')` → `null`; `('credit_card',null,'Denner')` → `null`; espaços extras aparados.
- [ ] **Step 2: Rodar e ver falhar:** `npm test -w client -- account-name` → FAIL.
- [ ] **Step 3: Implementar** `suggestAccountName` (prefixo `CC` para `credit_card`, `CD` para `checking`/`savings`, sem prefixo → `null`; exige instituição; junta as partes não vazias com um espaço).
- [ ] **Step 4: Tipos e API:** estender `Lookup` e as duas funções do `api.ts` como em Interfaces.
- [ ] **Step 5: `LookupsPage` (ramo `kind === 'payment'`)**, nos dois formulários (novo e edição):
  - trocar o seletor "Tipo da conta ou carteira" por **Tipo** com: Conta corrente, Poupança, Cartão de crédito, Cartão benefício (VR/VA), Dinheiro ou carteira, Não classificada;
  - campos **Instituição**, **Titular** (com `<datalist>` dos titulares já usados nas formas de pagamento carregadas), **Final do cartão** (4 dígitos, `inputMode="numeric"`, `maxLength=4`);
  - para Cartão de crédito, **Dia do fechamento** e **Dia do vencimento** (1 a 31); ocultos nos outros tipos;
  - botão **Usar nome sugerido** que preenche o nome com `suggestAccountName(...)` (desabilitado quando retorna `null`); o nome continua livre;
  - na listagem, ao lado do selo atual, mostrar tipo, instituição, titular, `final NNNN` e, para cartão com dias, `fecha dia X · vence dia Y`; contas sem tipo mantêm o selo de hoje;
  - as chamadas `api.createLookup`/`api.renameLookup` passam `accountType`, `institution`, `holder`, `lastDigits`, `closingDay`, `dueDay`; erros da API aparecem no toast como hoje.
- [ ] **Step 6: Build e testes:** `npm run build` e `npm test` (suíte inteira, uma vez) → verdes; contagem não menor que a baseline do AGENTS.md (736) mais os testes novos.
- [ ] **Step 7: Conferir na tela** com **cópia descartável** do banco: `DATABASE_PATH=<arquivo em /tmp/claude-1000/s/190643977751/scratchpad/> `, subir pelo `preview_start` (nunca `data/finance.db` real). Criar `CC Nubank Denner` (cartão, final fictício `0042`, fecha 5, vence 12) e `CD Inter DJC`; trocar o cartão para corrente e ver os dias sumirem; conferir o saldo das contas antigas igual ao de antes. Parar o servidor que eu mesmo iniciei.
- [ ] **Step 8: Commit:** `✨ feat(accounts): account fields and suggested name in payment methods form`.

---

### Task 4: Gate, docs e publicação

**Files:**
- Modify: `docs/HANDOFF.md` (seção do Módulo 2: PR 1 de contas entregue, links para spec e plano), spec (`Estado:` → aprovado, PR 1 em andamento)

- [ ] **Step 1:** `grep -rn "console.log\|debugger\|\.only\|\.skip" server/src server/tests client/src` sem novidades no diff.
- [ ] **Step 2:** `npm run build` e `npm test` verdes; anotar a contagem final.
- [ ] **Step 3:** atualizar `docs/HANDOFF.md` e o `Estado` da spec.
- [ ] **Step 4:** `git fetch origin` e confirmar que a branch está sobre a `develop` atual; `git push -u origin feat/accounts-types`; abrir PR para `develop` com o rodapé padrão (o PR leva também o desenho e o plano). Não mesclar sem pedido do usuário.
