import type {
  AccountCashFlowResult,
  Bill,
  BarcodeFromPdfResult,
  BoletoReading,
  BarcodeParseResult,
  BillAgenda,
  BillAttachment,
  BillDecision,
  BillForecast,
  BillImportMapping,
  BillImportPreview,
  BillImportSummary,
  BillListFilters,
  BillListResponse,
  BillTemplate,
  BillTemplateInput,
  BillTemplateUpdate,
  PayBillInput,
  AccountInput,
  CategoryClassification,
  CategoryDecisionsPayload,
  ColumnMapping,
  ConsolidationResponse,
  DateField,
  ImportBatch,
  CopiedNfceImportResult,
  CopiedNfcePreview,
  NfceBatchImportResult,
  NfceBatchInspection,
  NfceBatchPreview,
  ImportMappingTemplate,
  ImportOverrides,
  ImportPreview,
  ImportSummary,
  InstallmentRecoveryProposal,
  Lookup,
  Meta,
  ReconciliationResult,
  RejectedTransferRecord,
  Purchase,
  PurchaseReconciliationCandidates,
  PurchaseReconciliationInput,
  PaymentBalanceHistory,
  Transaction,
  TransactionFilters,
  TransactionInput,
  TransactionKind,
  TransactionListResponse,
  TransferCandidate,
  TransferDecision,
} from './types';

export interface TransferRecord {
  id: number;
  outgoingTransactionId: number;
  incomingTransactionId: number;
  confidence: string;
  origin: string;
  createdAt: string;
}

export class ApiError extends Error {
  status: number;
  issues?: { path?: string; message: string }[];

  constructor(status: number, message: string, issues?: { path?: string; message: string }[]) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.issues = issues;
  }
}

const RELOAD_KEY = 'finance:reloaded-at';

/** 401 = sessão do Cloudflare Access vencida: recarregar leva ao login. No máximo uma vez por minuto, para não entrar em laço. */
function reloadForLogin(): void {
  const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  window.location.reload();
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  // Sem ele o Access responde a sessão vencida com 302 para outro domínio (que o fetch não segue), e não com 401.
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api${path}`, { ...options, headers });
  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { error: text };
    }
  }

  if (!response.ok) {
    if (response.status === 401) reloadForLogin();
    const data = (payload ?? {}) as {
      error?: string;
      issues?: { path?: string; message: string }[];
    };
    throw new ApiError(
      response.status,
      data.error ?? 'Não foi possível concluir a operação.',
      data.issues,
    );
  }

  return payload as T;
}

function queryString(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const api = {
  getMeta: () => request<Meta>('/meta'),

  listPurchases: () => request<Purchase[]>('/purchases'),
  getPurchaseReconciliationCandidates: (id: number) => request<PurchaseReconciliationCandidates>(`/purchases/${id}/reconciliation/candidates`),
  reconcilePurchase: (id: number, input: PurchaseReconciliationInput) => request<Purchase>(`/purchases/${id}/reconciliation`, { method: 'POST', body: JSON.stringify(input) }),
  getPaymentBalanceHistory: (id: number) => request<PaymentBalanceHistory>(`/payment-methods/${id}/balance-history`),
  undoPurchaseReconciliation: (id: number) => request<Purchase>(`/purchases/${id}/reconciliation`, { method: 'DELETE' }),
  updatePurchaseItemsCategory: (purchaseId: number, itemIds: number[], categoryId: number | null) =>
    request<{ updated: number }>(`/purchases/${purchaseId}/items/category`, {
      method: 'PATCH',
      body: JSON.stringify({ itemIds, categoryId }),
    }),
  updatePurchaseCategory: (id: number, categoryId: number | null) =>
    request<Purchase>(`/purchases/${id}/category`, {
      method: 'PATCH',
      body: JSON.stringify({ categoryId }),
    }),
  getPurchase: (id: number) => request<Purchase>(`/purchases/${id}`),
  previewPurchase: (url: string) =>
    request<{
      state: 'RJ' | 'SP' | 'TO';
      purchase: Purchase | null;
      alreadyImported: boolean;
      existingPurchaseId: number | null;
      previewToken: string | null;
    }>('/purchases/preview', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
  importPurchase: (previewToken: string) =>
    request<{ id: number; duplicate: boolean }>('/purchases/import', {
      method: 'POST',
      body: JSON.stringify({ previewToken }),
    }),
  previewNfcePdf: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ state: "RJ" | "MG"; purchase: Purchase | null; alreadyImported: boolean; existingPurchaseId: number | null }>("/purchases/pdf/preview", { method: "POST", body: form });
  },
  importNfcePdf: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ id: number; duplicate: boolean }>("/purchases/pdf/import", { method: "POST", body: form });
  },
  inspectNfceBatch: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ inspection: NfceBatchInspection }>('/purchases/batch/inspect', {
      method: 'POST',
      body: form,
    });
  },
  previewNfceBatch: (file: File, column: number | null) => {
    const form = new FormData();
    form.append('file', file);
    if (column !== null) form.append('column', String(column));
    return request<NfceBatchPreview>('/purchases/batch/preview', {
      method: 'POST',
      body: form,
    });
  },
  importNfceBatch: (file: File, column: number | null, lines: number[]) => {
    const form = new FormData();
    form.append('file', file);
    if (column !== null) form.append('column', String(column));
    form.append('lines', JSON.stringify(lines));
    return request<NfceBatchImportResult>('/purchases/batch/import', {
      method: 'POST',
      body: form,
    });
  },

  previewCopiedNfceText: (text: string) =>
    request<CopiedNfcePreview>('/purchases/copied-text/preview', {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  importCopiedNfceText: (text: string, blocks: number[]) =>
    request<CopiedNfceImportResult>('/purchases/copied-text/import', {
      method: 'POST',
      body: JSON.stringify({ text, blocks }),
    }),

  listTransactions: (filters: TransactionFilters) =>
    request<TransactionListResponse>(
      `/transactions${queryString({
        year: filters.year,
        month: filters.month,
        dateField: filters.dateField,
        categoryId: filters.categoryId,
        paymentMethodId: filters.paymentMethodId,
        search: filters.search,
        kind: filters.kind,
        sortBy: filters.sortBy,
        sortDir: filters.sortDir,
        page: filters.page,
        pageSize: filters.pageSize,
      })}`,
    ),

  getTransaction: (id: number) => request<Transaction>(`/transactions/${id}`),

  createTransaction: (input: TransactionInput) =>
    request<Transaction>('/transactions', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateTransaction: (id: number, input: TransactionInput) =>
    request<Transaction>(`/transactions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  deleteTransaction: (id: number) =>
    request<{ ok: true }>(`/transactions/${id}`, { method: 'DELETE' }),

  bulkUpdate: (ids: number[], changes: { categoryId?: number; paymentMethodId?: number }) =>
    request<{ updated: number }>('/transactions/bulk', {
      method: 'PATCH',
      body: JSON.stringify({ ids, ...changes }),
    }),

  bulkDelete: (ids: number[]) =>
    request<{ deleted: number }>('/transactions/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),

  listLookups: (kind: 'category' | 'payment') =>
    request<Lookup[]>(kind === 'category' ? '/categories' : '/payment-methods'),

  createLookup: (
    kind: 'category' | 'payment',
    name: string,
    color?: string | null,
    classification?: CategoryClassification | null,
    balanceType?: 'credit' | 'debit' | 'wallet' | 'unclassified',
    account?: AccountInput,
  ) =>
    request<Lookup>(kind === 'category' ? '/categories' : '/payment-methods', {
      method: 'POST',
      body: JSON.stringify({ name, color, classification, balanceType, ...account }),
    }),

  renameLookup: (
    kind: 'category' | 'payment',
    id: number,
    name: string,
    color?: string | null,
    classification?: CategoryClassification | null,
    balanceType?: 'credit' | 'debit' | 'wallet' | 'unclassified',
    account?: AccountInput,
  ) =>
    request<Lookup>(`${kind === 'category' ? '/categories' : '/payment-methods'}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name, color, classification, balanceType, ...account }),
    }),

  deleteLookup: (kind: 'category' | 'payment', id: number, reassignTo?: number) =>
    request<{ reassigned: number }>(
      `${kind === 'category' ? '/categories' : '/payment-methods'}/${id}${queryString({
        reassignTo,
      })}`,
      { method: 'DELETE' },
    ),

  previewImport: (
    file: File,
    mapping?: ColumnMapping,
    overrides?: ImportOverrides,
    toleranceDays?: number,
    templateId?: number,
    options?: {
      destinationPaymentMethodId?: number | null;
      categoryDecisions?: CategoryDecisionsPayload;
    },
  ) => {
    const form = new FormData();
    form.append('file', file);
    if (mapping) form.append('mapping', JSON.stringify(mapping));
    if (overrides) form.append('overrides', JSON.stringify(overrides));
    if (toleranceDays !== undefined) form.append('toleranceDays', String(toleranceDays));
    if (templateId !== undefined) form.append('templateId', String(templateId));
    if (options?.destinationPaymentMethodId !== undefined && options.destinationPaymentMethodId !== null) {
      form.append('destinationPaymentMethodId', String(options.destinationPaymentMethodId));
    }
    if (options?.categoryDecisions) {
      form.append('categoryDecisions', JSON.stringify(options.categoryDecisions));
    }
    return request<ImportPreview>('/imports/preview', { method: 'POST', body: form });
  },

  importFile: (
    file: File,
    options: {
      mapping: ColumnMapping;
      overrides?: ImportOverrides;
      skipDuplicates: boolean;
      rejectedRows: number[];
      /** Linhas que o usuário escolheu importar mesmo sendo duplicatas. */
      includedDuplicateRows?: number[];
      toleranceDays?: number;
      transferDecisions?: Record<string, TransferDecision>;
      billDecisions?: Record<string, BillDecision>;
      templateId?: number;
      destinationPaymentMethodId?: number | null;
      categoryDecisions?: CategoryDecisionsPayload;
    },
  ) => {
    const form = new FormData();
    form.append('file', file);
    form.append('mapping', JSON.stringify(options.mapping));
    form.append('overrides', JSON.stringify(options.overrides ?? {}));
    form.append('skipDuplicates', String(options.skipDuplicates));
    form.append('rejectedRows', JSON.stringify(options.rejectedRows));
    if (options.includedDuplicateRows !== undefined) {
      form.append('includedDuplicateRows', JSON.stringify(options.includedDuplicateRows));
    }
    if (options.toleranceDays !== undefined) {
      form.append('toleranceDays', String(options.toleranceDays));
    }
    if (options.transferDecisions) {
      form.append('transferDecisions', JSON.stringify(options.transferDecisions));
    }
    if (options.billDecisions) {
      form.append('billDecisions', JSON.stringify(options.billDecisions));
    }
    if (options.templateId !== undefined) {
      form.append('templateId', String(options.templateId));
    }
    if (options.destinationPaymentMethodId !== undefined && options.destinationPaymentMethodId !== null) {
      form.append('destinationPaymentMethodId', String(options.destinationPaymentMethodId));
    }
    if (options.categoryDecisions) {
      form.append('categoryDecisions', JSON.stringify(options.categoryDecisions));
    }
    return request<ImportSummary>('/imports', { method: 'POST', body: form });
  },

  getImports: () => request<{ batches: ImportBatch[] }>('/imports'),

  getBills: (year: number, month: number, filters: BillListFilters = {}) =>
    request<BillListResponse>(
      `/bills${queryString({ year, month, state: filters.state, q: filters.q, categoryId: filters.categoryId })}`,
    ),

  getBill: (id: number) => request<{ bill: Bill }>(`/bills/${id}`),

  getBillAgenda: (days = 7) => request<BillAgenda>(`/bills/agenda${queryString({ days })}`),

  getBillForecast: (months = 3, past = 0) =>
    request<BillForecast>(`/bills/forecast${queryString({ months, past: past || undefined })}`),

  payBill: (id: number, input: PayBillInput) =>
    request<{ bill: Bill }>(`/bills/${id}/pay`, { method: 'POST', body: JSON.stringify(input) }),

  bulkPayBills: (ids: number[], paidAt: string) =>
    request<{ updated: number; paidCents: number }>('/bills/bulk-pay', {
      method: 'POST',
      body: JSON.stringify({ ids, paidAt }),
    }),

  /** Boleto agrupado: um lançamento novo paga todas as contas. */
  payBillsGroup: (
    ids: number[],
    input: { paidAt: string; paymentMethodId: number; categoryId?: number | null; description?: string | null },
  ) =>
    request<{ updated: number; paidCents: number; transactionId: number }>('/bills/group-pay', {
      method: 'POST',
      body: JSON.stringify({ ids, mode: 'transaction', ...input }),
    }),

  bulkSkipBills: (ids: number[]) =>
    request<{ updated: number }>('/bills/bulk-skip', { method: 'POST', body: JSON.stringify({ ids }) }),

  undoBillPayment: (id: number, paymentId: number) =>
    request<{ bill: Bill }>(`/bills/${id}/payments/${paymentId}`, { method: 'DELETE' }),

  previewBillsImport: (file: File, mapping?: BillImportMapping) => {
    const form = new FormData();
    form.append('file', file);
    if (mapping) form.append('mapping', JSON.stringify(mapping));
    return request<BillImportPreview>('/bills/import/preview', { method: 'POST', body: form });
  },

  importBills: (file: File, options: { mapping: BillImportMapping; skipDuplicates: boolean; rejectedRows: number[] }) => {
    const form = new FormData();
    form.append('file', file);
    form.append('mapping', JSON.stringify(options.mapping));
    form.append('skipDuplicates', String(options.skipDuplicates));
    form.append('rejectedRows', JSON.stringify(options.rejectedRows));
    return request<BillImportSummary>('/bills/import', { method: 'POST', body: form });
  },

  parseBarcode: (barcode: string) =>
    request<BarcodeParseResult>('/bills/barcode/parse', { method: 'POST', body: JSON.stringify({ barcode }) }),

  uploadBillAttachment: (id: number, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ attachment: BillAttachment }>(`/bills/${id}/attachments`, { method: 'POST', body: form });
  },

  /** Procura a linha digitável no texto do PDF anexado; não grava. */
  readBarcodeFromAttachment: (id: number, attachmentId: number) =>
    request<BarcodeFromPdfResult>(`/bills/${id}/attachments/${attachmentId}/barcode`, { method: 'POST' }),

  deleteBillAttachment: (id: number, attachmentId: number) =>
    request<{ ok: true }>(`/bills/${id}/attachments/${attachmentId}`, { method: 'DELETE' }),

  /** Endereço para abrir o anexo no navegador (o servidor responde com o tipo do arquivo). */
  billAttachmentUrl: (id: number, attachmentId: number) => `/api/bills/${id}/attachments/${attachmentId}`,

  unpayBill: (id: number) => request<{ bill: Bill }>(`/bills/${id}/unpay`, { method: 'POST' }),

  skipBill: (id: number) => request<{ bill: Bill }>(`/bills/${id}/skip`, { method: 'POST' }),

  unskipBill: (id: number) => request<{ bill: Bill }>(`/bills/${id}/unskip`, { method: 'POST' }),

  scheduleBill: (id: number, scheduledFor: string | null) =>
    request<{ bill: Bill }>(`/bills/${id}/schedule`, {
      method: 'POST',
      body: JSON.stringify({ scheduledFor }),
    }),

  listBillTemplates: (includeInactive = false) =>
    request<{ templates: BillTemplate[] }>(`/bill-templates${queryString({ includeInactive: includeInactive ? 'true' : undefined })}`),

  getBillTemplate: (id: number) => request<{ template: BillTemplate }>(`/bill-templates/${id}`),

  previewBillTemplate: (input: BillTemplateInput) =>
    request<{ dates: { sequence: number; dueDate: string }[] }>('/bill-templates/preview', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  createBillTemplate: (input: BillTemplateInput) =>
    request<{ template: BillTemplate }>('/bill-templates', { method: 'POST', body: JSON.stringify(input) }),

  updateBillTemplate: (
    id: number,
    input: BillTemplateUpdate,
    options: { scope?: 'all' | 'future'; from?: string } = {},
  ) =>
    request<{ template: BillTemplate }>(
      `/bill-templates/${id}${queryString({ scope: options.scope, from: options.from })}`,
      { method: 'PUT', body: JSON.stringify(input) },
    ),

  deleteBillTemplate: (id: number) =>
    request<{ removed: true; deletedOccurrences: number }>(`/bill-templates/${id}`, { method: 'DELETE' }),

  createBill: (input: {
    description: string;
    amountCents: number;
    dueDate: string;
    categoryId: number;
    paymentMethodId?: number | null;
    notes?: string | null;
    scheduledFor?: string | null;
    barcode?: string | null;
  }) =>
    request<{ bill: Bill }>('/bills', { method: 'POST', body: JSON.stringify(input) }),

  /** Lê um boleto em PDF: valor e vencimento pela linha digitável, descrição e categoria sugeridas; não grava. */
  readBoleto: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<BoletoReading>('/bills/boleto/read', { method: 'POST', body: form });
  },

  updateBill: (
    id: number,
    input: {
      description?: string;
      amountCents?: number;
      dueDate?: string;
      categoryId?: number;
      paymentMethodId?: number | null;
      notes?: string | null;
      scheduledFor?: string | null;
      barcode?: string | null;
    },
  ) => request<{ bill: Bill }>(`/bills/${id}`, { method: 'PUT', body: JSON.stringify(input) }),

  deleteBill: (id: number) =>
    request<{ removed: boolean; skipped: boolean }>(`/bills/${id}`, { method: 'DELETE' }),

  listMappingTemplates: () =>
    request<{ templates: ImportMappingTemplate[] }>('/imports/mappings'),

  saveMappingTemplate: (input: { name: string; headers: string[]; mapping: ColumnMapping }) =>
    request<{ template: ImportMappingTemplate }>('/imports/mappings', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  deleteMappingTemplate: (id: number) =>
    request<{ removed: true }>(`/imports/mappings/${id}`, { method: 'DELETE' }),

  getTransferCandidates: (transactionId: number, toleranceDays?: number) =>
    request<{ candidates: TransferCandidate[] }>(
      `/transactions/${transactionId}/transfer-candidates${queryString({ toleranceDays })}`,
    ),

  linkTransfer: (
    outgoingTransactionId: number,
    incomingTransactionId: number,
    confidence?: 'high' | 'probable' | 'manual',
  ) =>
    request<TransferRecord>('/transfers', {
      method: 'POST',
      body: JSON.stringify({ outgoingTransactionId, incomingTransactionId, confidence }),
    }),

  unlinkTransfer: (id: number) =>
    request<{ removed: true }>(`/transfers/${id}`, { method: 'DELETE' }),

  getReconciliation: (toleranceDays: number, includeRejected: boolean) =>
    request<ReconciliationResult>(
      `/transfers/reconciliation${queryString({
        toleranceDays,
        includeRejected: includeRejected ? 'true' : undefined,
      })}`,
    ),

  rejectTransferPair: (outgoingTransactionId: number, incomingTransactionId: number) =>
    request<RejectedTransferRecord>('/transfers/rejections', {
      method: 'POST',
      body: JSON.stringify({ outgoingTransactionId, incomingTransactionId }),
    }),

  clearTransferRejection: (outgoingTransactionId: number, incomingTransactionId: number) =>
    request<{ removed: number }>('/transfers/rejections/clear', {
      method: 'POST',
      body: JSON.stringify({ outgoingTransactionId, incomingTransactionId }),
    }),

  clearAllTransferRejections: () =>
    request<{ removed: number }>('/transfers/rejections', { method: 'DELETE' }),

  getInstallmentRecovery: () =>
    request<{ proposals: InstallmentRecoveryProposal[] }>('/installments/recovery'),

  applyInstallmentRecovery: (ids: number[]) =>
    request<{ updated: number; skipped: number[] }>('/installments/recovery', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),

  getConsolidation: (year: number, dateField: DateField, kind: string) =>
    request<ConsolidationResponse>(
      `/consolidation${queryString({ year, dateField, kind })}`,
    ),

  getAccountCashFlow: (year: number, dateField: DateField) =>
    request<AccountCashFlowResult>(`/consolidation/cash-flow${queryString({ year, dateField })}`),

  getConsolidationDetails: (
    year: number,
    month: number,
    categoryId: number,
    dateField: DateField,
    kind: Exclude<TransactionKind, 'all'>,
  ) =>
    request<TransactionListResponse>(
      `/consolidation/details${queryString({
        year,
        month,
        categoryId,
        dateField,
        kind,
      })}`,
    ),
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.issues?.length) {
      return `${error.message} ${error.issues.map((issue) => issue.message).join(' ')}`;
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return 'Erro inesperado.';
}
