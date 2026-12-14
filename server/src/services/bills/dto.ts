import { eq, sql } from 'drizzle-orm';
import type { AppDatabase } from '../../db/client';
import { inIds } from '../../db/sql';
import { formatBarcodeDigits } from '../../lib/barcode';
import {
  billAttachments,
  billPayments,
  categories,
  paymentMethods,
  scheduledBills,
  transactions,
} from '../../db/schema';

export type BillState = 'open' | 'paid' | 'skipped';

/** Derivado de `state` + datas; nunca gravado. */
export type BillDisplayStatus =
  | 'overdue'
  | 'due_today'
  | 'scheduled'
  | 'upcoming'
  | 'paid'
  | 'skipped';

export const BILL_DISPLAY_STATUSES: readonly BillDisplayStatus[] = [
  'overdue',
  'due_today',
  'scheduled',
  'upcoming',
  'paid',
  'skipped',
];

/** Situação no formato da planilha de contas ('' aberta, AG agendada, PG paga); só entrada da importação. */
export type LegacyBillStatus = '' | 'AG' | 'PG';

export type BillPaymentOrigin = 'manual' | 'import_match' | 'migration';

export interface BillPaymentDto {
  id: number;
  /** null quando o pagamento foi registrado sem lançamento. */
  transactionId: number | null;
  amountCents: number;
  paidAt: string;
  origin: BillPaymentOrigin;
  /** true quando o lançamento foi criado pelo próprio pagamento (desfazer apaga). */
  createdTransaction: boolean;
  paymentMethodName: string | null;
  transactionDescription: string | null;
  /** Contas pagas pelo mesmo lançamento (boleto agrupado); 1 no pagamento comum. */
  groupSize: number;
}

export interface BillAttachmentDto {
  id: number;
  filename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface BillDto {
  id: number;
  templateId: number | null;
  sequence: number | null;
  description: string;
  amountCents: number;
  dueDate: string;
  state: BillState;
  displayStatus: BillDisplayStatus;
  scheduledFor: string | null;
  paidAt: string | null;
  paidCents: number | null;
  /** Soma dos pagamentos parciais de uma conta ainda em aberto; 0 nos demais casos. */
  partialPaidCents: number;
  /** true quando o "pago" veio da migração do status PG, sem lançamento. */
  migratedPayment: boolean;
  categoryId: number;
  categoryName: string;
  paymentMethodId: number | null;
  paymentMethodName: string | null;
  notes: string | null;
  /** Linha digitável (só dígitos) e a mesma formatada para leitura. */
  barcode: string | null;
  barcodeFormatted: string | null;
  payments: BillPaymentDto[];
  attachments: BillAttachmentDto[];
  createdAt: string;
  updatedAt: string;
}

export interface BillSummary {
  /** Soma das contas não puladas. */
  totalCents: number;
  openCents: number;
  paidCents: number;
  overdueCents: number;
  statusCounts: Record<BillDisplayStatus, number>;
}

export type BillRow = typeof scheduledBills.$inferSelect;

export interface JoinedBillRow {
  bill: BillRow;
  categoryName: string;
  paymentMethodName: string | null;
}

export function billSelection(db: AppDatabase) {
  return db
    .select({
      bill: scheduledBills,
      categoryName: categories.name,
      paymentMethodName: paymentMethods.name,
    })
    .from(scheduledBills)
    .innerJoin(categories, eq(scheduledBills.categoryId, categories.id))
    .leftJoin(paymentMethods, eq(scheduledBills.paymentMethodId, paymentMethods.id));
}

export function billState(value: string): BillState {
  if (value === 'paid' || value === 'skipped') return value;
  return 'open';
}

export function displayStatusOf(
  bill: Pick<BillRow, 'state' | 'dueDate' | 'scheduledFor'>,
  today: string,
): BillDisplayStatus {
  const state = billState(bill.state);
  if (state === 'paid') return 'paid';
  if (state === 'skipped') return 'skipped';
  if (bill.dueDate < today) return 'overdue';
  if (bill.dueDate === today) return 'due_today';
  if (bill.scheduledFor) return 'scheduled';
  return 'upcoming';
}

export function loadPayments(db: AppDatabase, billIds: number[]): Map<number, BillPaymentDto[]> {
  const result = new Map<number, BillPaymentDto[]>();
  if (billIds.length === 0) return result;
  const rows = db
    .select({
      payment: billPayments,
      transactionDescription: transactions.description,
      paymentMethodName: paymentMethods.name,
    })
    .from(billPayments)
    .leftJoin(transactions, eq(billPayments.transactionId, transactions.id))
    .leftJoin(paymentMethods, eq(transactions.paymentMethodId, paymentMethods.id))
    .where(inIds(billPayments.billId, billIds))
    .orderBy(billPayments.id)
    .all();
  const transactionIds = [...new Set(rows.map((row) => row.payment.transactionId).filter((id): id is number => id !== null))];
  const groupSizes = new Map<number, number>();
  if (transactionIds.length > 0) {
    for (const group of db
      .select({ transactionId: billPayments.transactionId, count: sql<number>`count(*)` })
      .from(billPayments)
      .where(inIds(billPayments.transactionId, transactionIds))
      .groupBy(billPayments.transactionId)
      .all()) {
      if (group.transactionId !== null) groupSizes.set(group.transactionId, group.count);
    }
  }
  for (const row of rows) {
    const list = result.get(row.payment.billId) ?? [];
    list.push({
      id: row.payment.id,
      transactionId: row.payment.transactionId,
      amountCents: row.payment.amountCents,
      paidAt: row.payment.paidAt,
      origin: row.payment.origin as BillPaymentOrigin,
      createdTransaction: row.payment.createdTransaction === 1,
      paymentMethodName: row.paymentMethodName ?? null,
      transactionDescription: row.transactionDescription,
      groupSize: row.payment.transactionId !== null ? (groupSizes.get(row.payment.transactionId) ?? 1) : 1,
    });
    result.set(row.payment.billId, list);
  }
  return result;
}

/** Metadados dos anexos (sem o conteúdo), por conta. */
export function loadAttachmentMeta(db: AppDatabase, billIds: number[]): Map<number, BillAttachmentDto[]> {
  const result = new Map<number, BillAttachmentDto[]>();
  if (billIds.length === 0) return result;
  const rows = db
    .select({
      id: billAttachments.id,
      billId: billAttachments.billId,
      filename: billAttachments.filename,
      contentType: billAttachments.contentType,
      sizeBytes: billAttachments.sizeBytes,
      createdAt: billAttachments.createdAt,
    })
    .from(billAttachments)
    .where(inIds(billAttachments.billId, billIds))
    .orderBy(billAttachments.id)
    .all();
  for (const { billId, ...attachment } of rows) {
    const list = result.get(billId) ?? [];
    list.push(attachment);
    result.set(billId, list);
  }
  return result;
}

export function toBillDto(
  row: JoinedBillRow,
  today: string,
  payments: BillPaymentDto[] = [],
  attachments: BillAttachmentDto[] = [],
): BillDto {
  const { bill } = row;
  return {
    id: bill.id,
    templateId: bill.templateId ?? null,
    sequence: bill.sequence ?? null,
    description: bill.description,
    amountCents: bill.amountCents,
    dueDate: bill.dueDate,
    state: billState(bill.state),
    displayStatus: displayStatusOf(bill, today),
    scheduledFor: bill.scheduledFor ?? null,
    paidAt: bill.paidAt ?? null,
    paidCents: bill.paidCents ?? null,
    partialPaidCents: billState(bill.state) === 'open' ? payments.reduce((sum, payment) => sum + payment.amountCents, 0) : 0,
    migratedPayment: bill.migratedPayment === 1,
    categoryId: bill.categoryId,
    categoryName: row.categoryName,
    paymentMethodId: bill.paymentMethodId ?? null,
    paymentMethodName: row.paymentMethodName ?? null,
    notes: bill.notes ?? null,
    barcode: bill.barcode ?? null,
    barcodeFormatted: bill.barcode ? formatBarcodeDigits(bill.barcode) : null,
    payments,
    attachments,
    createdAt: bill.createdAt,
    updatedAt: bill.updatedAt,
  };
}

/** Converte linhas já carregadas em DTOs, anexando os pagamentos em uma única consulta. */
export function toBillDtos(db: AppDatabase, rows: JoinedBillRow[], today: string): BillDto[] {
  const ids = rows.map((row) => row.bill.id);
  const payments = loadPayments(db, ids);
  const attachments = loadAttachmentMeta(db, ids);
  return rows.map((row) => toBillDto(row, today, payments.get(row.bill.id) ?? [], attachments.get(row.bill.id) ?? []));
}

export function emptySummary(): BillSummary {
  return {
    totalCents: 0,
    openCents: 0,
    paidCents: 0,
    overdueCents: 0,
    statusCounts: { overdue: 0, due_today: 0, scheduled: 0, upcoming: 0, paid: 0, skipped: 0 },
  };
}

export function summarize(bills: BillDto[]): BillSummary {
  const summary = emptySummary();
  for (const bill of bills) {
    summary.statusCounts[bill.displayStatus] += 1;
    if (bill.state === 'skipped') continue;
    summary.totalCents += bill.amountCents;
    if (bill.state === 'paid') {
      summary.paidCents += bill.paidCents ?? bill.amountCents;
      continue;
    }
    // Pagamentos parciais contam como pagos; só o restante fica em aberto.
    const remaining = Math.max(0, bill.amountCents - bill.partialPaidCents);
    summary.paidCents += bill.partialPaidCents;
    summary.openCents += remaining;
    if (bill.displayStatus === 'overdue') summary.overdueCents += remaining;
  }
  return summary;
}
