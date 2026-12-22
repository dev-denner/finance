# Contas e fatura de cartão (Módulo 2, M2-01 e M2-09)

Data: 2026-12-21. Estado: aguardando aprovação do usuário.

## Intenção

O usuário quer ver cada conta e cada cartão separados, com saldo e fatura, e que a importação de extratos caia na conta certa sem escolher toda vez. Hoje `payment_methods` faz o papel de conta: tem nome e `balance_type` (`credit`, `debit`, `wallet`, `unclassified`), e o saldo já é calculado por conta (`lookups.ts`). Faltam tipo de conta, instituição, dia de fechamento e vencimento do cartão, a fatura e o pagamento da fatura.

## Objetivos

- Tipo e instituição por conta; fechamento e vencimento por cartão.
- Fatura por cartão e mês: total, período, situação (aberta, fechada, paga), lançamentos e pagamentos.
- Conferência opcional: o usuário informa o total que o banco mostra e vê a diferença.
- Pagamento da fatura como transferência conta → cartão, reaproveitando `transfers`.

## Não objetivos

- Limite, bandeira, cor e ícone da conta.
- Juros, rotativo, fatura parcelada e multa.
- Ler o PDF da fatura e perfis de arquivo de cartão: ficam no PR 4 (abaixo), depois dos PRs 1 a 3, e cada perfil depende de arquivo de exemplo do usuário.
- Open Finance; várias moedas.
- Anti-objetivo: mudar o que o saldo atual mostra ou quebrar compras, conciliação e contas a pagar, que apontam para `payment_methods`.

## Abordagens consideradas

- **A. Fatura calculada na hora.** Sem tabela nova; o total de uma fatura fechada oscila se entrar lançamento antigo.
- **B. Tabela `card_statements`.** Total fixo, mas mais uma migração e risco de ficar fora de sincronia com importações e edições.
- **C. Calculada, com conferência.** A, mais o total informado do banco para mostrar a diferença. **Escolhida pelo usuário.**

## Desenho

### Dados (migração `0022`, aditiva)

Em `payment_methods` (ids preservados), colunas novas:

- `account_type`: `checking`, `savings`, `credit_card`, `benefit_card`, `cash`, `unclassified` (padrão).
- `institution`: texto, opcional.
- `closing_day` e `due_day`: 1 a 31, só para `credit_card` (check no banco).

Preenchimento da migração: `balance_type = credit` vira `credit_card`; `debit` vira `checking`; `wallet` e `unclassified` ficam `unclassified` até o usuário escolher (VR/VA e dinheiro não se distinguem sozinhos). `balance_type` continua existindo e continua mandando no comportamento do saldo; ao gravar o tipo, o servidor ajusta `balance_type` (`credit_card` → `credit`, `checking` e `savings` → `debit`, `benefit_card` e `cash` → `wallet`). Cartão sem `closing_day` e `due_day` não tem fatura calculada.

Tabela nova `card_statement_checks`: `payment_method_id`, `due_month` (`YYYY-MM`), `bank_total_cents`, `created_at`/`updated_at`, único por (cartão, mês). Só guarda o total informado.

### Fatura (função pura em `server/src/services/card-statements.ts`)

- Vencimento da fatura do mês M: dia `due_day` de M (limitado ao último dia do mês). Fechamento: dia `closing_day`, no mês M se `closing_day < due_day`, senão em M-1. Período: dia seguinte ao fechamento anterior até o fechamento.
- Um lançamento do cartão pertence à fatura do mês do seu `due_date` quando `due_date_source = 'file'`; nos demais casos, pela data da compra dentro do período.
- Total da fatura = soma dos lançamentos de despesa do cartão naquela fatura, menos estornos/créditos do próprio cartão.
- Situação: **aberta** (antes do fechamento), **fechada** (passou o fechamento), **paga** (pagamentos alocados cobrem o total). Pagamentos são as entradas do cartão ligadas a uma transferência (`transfers`), alocadas da fatura fechada mais antiga para a mais nova.
- Conferência: se existe `bank_total_cents`, a tela mostra a diferença para o total calculado, sem alterar o total.

### Telas e API

- Cadastro de formas de pagamento (`LookupsPage`) ganha tipo, instituição e, para cartão, fechamento e vencimento; o saldo atual continua igual.
- Página nova de faturas (`/faturas`): escolhe o cartão, navega por mês, mostra total, período, vencimento, situação, campo "total do banco" com a diferença, lançamentos e pagamentos.
- Rotas: `GET /api/card-statements?paymentMethodId=&month=`, `PUT /api/card-statements/check` (grava o total do banco). Validação com Zod na rota.
- Pagar a fatura: ação "pagar fatura" que cria a transferência conta → cartão (reaproveita `services/transfers.ts`); a importação de extrato sugere o par quando a saída parece pagamento do cartão (já existe a pista de `card_settlement` em `transfer-detection.ts`).

### Importação por perfil de cartão (PR 4, depois dos PRs 1 a 3)

Hoje o usuário monta uma planilha no layout aceito a partir do PDF ou do CSV do banco. A ideia é o sistema ler o arquivo do banco direto. Bancos do usuário: Nubank, Inter e BV (cartões dele e da esposa); CSV do Nubank e do Inter; PDF dos três.

- **A conta marcada decide o perfil.** Tipo e instituição da conta (já no PR 1) escolhem o perfil de leitura ao importar: "Nubank, cartão de crédito" usa o perfil do cartão Nubank. Assim o CSV do cartão e o da conta corrente do mesmo banco não se confundem.
- **A detecção só confirma.** O sistema olha o arquivo e, se ele não parecer do perfil da conta escolhida, avisa e pede confirmação antes de importar. Nunca troca o perfil sozinho.
- **Ordem:** CSV do Nubank e do Inter primeiro; PDFs depois, um banco por vez (Nubank, Inter, BV), porque o layout do PDF muda sem aviso.
- **Ganho com o PDF da fatura:** ele traz total, fechamento e vencimento. O total preenche o "total do banco" da conferência e confirma a premissa do `due_date` (ver riscos).
- Cada perfil só começa com um arquivo real de exemplo do usuário, conferido na máquina dele e fora do repositório; os testes usam arquivos fictícios no mesmo formato. Reaproveitar o que já existe em `services/import/` (perfis de arquivo, mapeamento, prévia) e a leitura de PDF dos boletos, se servir. Sem dependência nova sem aprovação.

## Entrega em PRs (todos para a `develop`)

1. Tipos, instituição, fechamento e vencimento: migração `0022` (com `npm run db:backup` antes), serviço, cadastro e testes.
2. Fatura calculada, conferência (`card_statement_checks`) e a página `/faturas`.
3. Pagamento da fatura como transferência e a sugestão na importação do extrato.
4. Importação por perfil de cartão: CSV (Nubank, Inter), depois PDF (Nubank, Inter, BV), com conta marcada e detecção como confirmação. Pode virar vários PRs, um por perfil.

## Restrições e riscos

- Backup antes de gerar a migração, como manda o AGENTS.md. No Worker a migração roda sozinha ao abrir o banco e não há backup pelo app (README, "Publicação na Cloudflare"); por isso a `0022` é só aditiva, sem apagar nem reescrever dados.
- Premissa a conferir com um arquivo real de cartão: que o `due_date` importado de cartão é o vencimento da fatura. Se não for, vale o plano B da regra (pela data da compra e fechamento) e o PR 2 ajusta a regra, sem mexer nos dados.
- Sem nova dependência. Dados de teste fictícios; nada do usuário entra no repositório.
- Baseline de testes: 600 no server + 132 no client mais o que os PRs de importação acrescentaram; não pode regredir.

## Deixado para quem for construir

- Nome das colunas e dos arquivos, detalhes de arredondamento e a ordem exata dos testes.
- Texto das telas em pt-BR, no estilo das telas atuais.
- Decisões menores marcadas como minhas: sem cor/ícone; `balance_type` mantido e derivado do tipo; alocação FIFO dos pagamentos entre faturas.
